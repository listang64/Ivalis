// Essais isolés des clés et du relevé de dépenses de la partie. Aucune relance payante automatique.
export const MODELES = {
    gpt: { nom: "GPT Image", cle: "openai", modele: "gpt-image-2" },
    fast: { nom: "FLUX 3.1 Fast", cle: "flux", modele: "flux-3.1-image" },
    quality: { nom: "FLUX 3.1 Quality", cle: "flux", modele: "flux-3.1-image" },
    nano: { nom: "Nano Banana 3", cle: "google", modele: "gemini-nano-banana-3" }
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

// Google AI Studio, USD HT. Catalogue LiteLLM 1.116.0.dev1, gemini/gemini-nano-banana-3.
// https://ai.google.dev/gemini-api/docs/pricing#gemini-nano-banana-3
export function prixGoogle(u) {
    const images = u?.candidatesTokensDetails?.filter(d => d.modality === "IMAGE")
        .reduce((n, d) => n + d.tokenCount, 0);
    const texte = images ? Math.max(0, (u.candidatesTokenCount || 0) - images) : 0;
    const cout = ((u?.promptTokenCount || 0) * 1.5 + (texte + (u?.thoughtsTokenCount || 0)) * 7.5) / 1e6;
    return { usd: cout + (images ? images * 30 / 1e6 : 0.0336), estime: !images || !u?.promptTokenCount };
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
        throw Object.assign(new Error(`${raison[r.status] || "Erreur du fournisseur"} (${r.status}).`), { status: r.status });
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

async function google(cle, etape, refs, signal) {
    const modele = MODELES.nano.modele;
    const parts = [{ text: etape.prompt }];
    for (const ref of refs) parts.push({ inlineData: { mimeType: "image/png", data: await lire(ref) } });
    const d = await json("https://generativelanguage.googleapis.com/v1beta/models/" + modele + ":generateContent",
        signal, { "x-goog-api-key": cle }, { contents: [{ role: "user", parts }],
            generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: etape.ratio, imageSize: "1K" } } });
    const img = d.candidates?.[0]?.content?.parts?.find(p => !p.thought && p.inlineData)?.inlineData;
    return { blob: image64(img?.data, img?.mimeType), prix: prixGoogle(d.usageMetadata) };
}

const apiBfl = "https://api.bfl.ai/v1/";
const relaisBfl = "http://127.0.0.1:31624/";

async function verifierRelais(code, signal) {
    // Vérifier le code du terminal avant de transmettre la clé au processus local.
    const donnees = await (await requete(relaisBfl + "etat", signal)).json();
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
    const empreinte = Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, "0")).join("");
    if (empreinte !== donnees.empreinte) throw new Error("Code temporaire du relais incorrect.");
}

async function telechargerBfl(source, signal) {
    // Les redirections du stockage sont autorisées uniquement sur ce GET sans clé.
    const r = await fetch(source, { signal, redirect: "follow", credentials: "omit",
        referrerPolicy: "no-referrer", ivalisUsage: "test-images" });
    if (!r.ok) throw new Error("Image indisponible (" + r.status + ").");
    const fichier = await r.blob();
    if (fichier.type && fichier.type !== "application/octet-stream") return fichier;
    const octets = new Uint8Array(await fichier.slice(0, 12).arrayBuffer());
    const debut = String.fromCharCode(...octets);
    const type = debut.startsWith("\x89PNG") ? "image/png" : debut.startsWith("\xff\xd8\xff") ? "image/jpeg" :
        debut.startsWith("RIFF") && debut.endsWith("WEBP") ? "image/webp" : "";
    return fichier.slice(0, fichier.size, type);
}

async function bfl(cle, mode, etape, refs, signal, { credit, relais, commandeCreee }, tache) {
    const headers = { "x-key": cle };
    const base = relais ? relaisBfl : apiBfl;
    let phase = "Relais local";
    try {
        if (relais) {
            await verifierRelais(relais, signal);
            headers["x-code"] = relais;
        }
        // Un seul POST par commande. Garder son identifiant même en cas d’échec du suivi.
        if (!tache.id) {
            phase = "Envoi";
            const [width, height] = etape.taille.split("x").map(Number);
            const d = await json(base + "flux-3.1-image", signal, headers, {
                prompt: etape.prompt, mode, width, height, output_format: "png",
                images: refs.length ? await Promise.all(refs.map(lire)) : undefined
            });
            if (!d.id) throw new Error("Aucun identifiant reçu. Vérifie la facturation.");
            Object.assign(tache, { id: d.id, cout: d.cost, suivi: d.polling_url });
            await commandeCreee?.();
        }
        phase = "Suivi";
        const canonique = base + "get_result?id=" + encodeURIComponent(tache.id);
        const url = new URL(!relais && tache.suivi || canonique);
        if (!relais && (url.protocol !== "https:" || !url.hostname.endsWith(".bfl.ai") || url.port || url.username || url.password))
            throw new Error("Adresse de suivi FLUX refusée.");
        if (!url.searchParams.has("id")) url.searchParams.set("id", tache.id);
        let suivi = url.href, echecs = 0, absences = 0;
        while (!signal.aborted) {
            await new Promise(resolve => setTimeout(resolve, 1500));
            let reponse;
            try {
                reponse = await (await requete(suivi, signal, headers)).json();
                echecs = 0;
            } catch (e) {
                if (signal.aborted) throw e;
                if (e.status === 404 && ++absences < 6) continue;
                if ((e instanceof TypeError || e.status >= 500) && ++echecs <= 2) {
                    if (e instanceof TypeError) suivi = canonique;
                    continue;
                }
                throw e;
            }
            const etat = reponse.status || reponse.state;
            if (["Pending", "Generating", "Reasoning", "Queued", "Processing"].includes(etat)) continue;
            if (etat === "Task not found" && ++absences < 6) continue;
            if (etat !== "Ready") {
                if (["Error", "Failed", "Request Moderated", "Content Moderated"].includes(etat)) delete tache.id;
                throw new Error(etat === "Task not found" ? "Tâche introuvable." : "Génération interrompue.");
            }
            phase = "Téléchargement";
            const cout = tache.cout ?? reponse.cost;
            const prix = Number.isFinite(cout) ? { usd: cout * credit, credits: cout, estime: true } : null;
            if (relais) return { blob: image64(reponse.png), prix };
            const source = reponse.result?.sample;
            if (!source?.startsWith("https://")) throw new Error("Lien d’image absent.");
            tache.image = source;
            try {
                return { blob: await telechargerBfl(source, signal), prix };
            } catch (e) {
                // Certains stockages signés refusent une lecture depuis le navigateur.
                // Cloudinary peut importer le fichier sans recevoir la clé Black Forest.
                if (signal.aborted || !(e instanceof TypeError) || !globalThis.IMAGES?.pret()) throw e;
                let transit;
                try {
                    transit = await globalThis.IMAGES.deposer(source, { dossier: "Ivalis/Tests-IA/Transit" });
                    return { blob: await telechargerBfl(transit.original, signal), prix };
                } catch { throw e; }
                finally { if (transit) await globalThis.IMAGES.supprimer(transit.id); }
            }
        }
        throw new Error("Délai dépassé.");
    } catch (e) {
        const raison = signal.aborted ? "Délai dépassé." : e instanceof TypeError
            ? (relais ? "Vérifie le relais local et les permissions du navigateur." : "Accès direct impossible. Essaie le relais local dans Paramètres.")
            : e instanceof SyntaxError ? "Réponse illisible." : e.message;
        const verifier = phase === "Envoi" && !e.status ? " Vérifie les crédits avant de relancer." : "";
        throw new Error("Black Forest · " + phase + " · " + raison + verifier);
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
        if (id === "gpt") return await openai(cle, etape, refs, signal);
        if (id === "nano") return await google(cle, etape, refs, signal);
        if (config.flux === "fal") return await fal(cle, id, etape, refs, signal);
        return await bfl(cle, id, etape, refs, signal, config, tache);
    } catch (e) {
        if (signal.aborted && !(MODELES[id].cle === "flux" && config.flux !== "fal")) throw new Error("Délai dépassé. Vérifie la facturation avant de relancer.");
        if (e instanceof TypeError) throw new Error("Connexion impossible. Vérifie le réseau et l’accès depuis le navigateur.");
        throw e;
    } finally { clearTimeout(attente); }
}
