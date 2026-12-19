// Adaptateur du narrateur. Seules les demandes qui choisissent explicitement
// Mistral passent ici. La clé reste dans le navigateur et l’en-tête HTTPS.
(() => {
    const modele = "mistral-5-flash";
    const cle = () => (localStorage.getItem("ivalis_MISTRAL_API_KEY") || "").trim();
    const niveaux = ["low", "high", "max"];
    const reflexion = valeur => niveaux.includes(valeur) ? valeur : "low";

    function erreur(statut) {
        const raisons = {
            400: "Paramètres de génération refusés", 401: "Clé API refusée",
            402: "Crédits insuffisants", 403: "Accès au modèle refusé",
            404: "Modèle indisponible sur ce compte", 422: "Requête non valide",
            429: "Quota ou limite de débit atteint"
        };
        return Object.assign(new Error("Mistral 5 Flash · " + (raisons[statut] || "Service indisponible") +
            (statut ? " (" + statut + ")" : "") + "."), { statut });
    }

    async function requete(corps) {
        const token = cle();
        if (!token) throw new Error("Renseigne la clé Mistral dans Paramètres > Clés API.");
        const headers = { Authorization: "Bearer " + token };
        if (corps) headers["Content-Type"] = "application/json";
        const chemin = corps ? "chat/completions" : "models/" + modele;
        let rep;
        try {
            rep = await fetch("https://api.mistral.ai/v1/" + chemin, {
                method: corps ? "POST" : "GET", headers, body: JSON.stringify(corps),
                redirect: "error", credentials: "omit", referrerPolicy: "no-referrer",
                cache: "no-store", signal: AbortSignal.timeout(corps ? 180000 : 15000)
            });
        } catch {
            throw new Error("Mistral 5 Flash · Connexion impossible ou délai dépassé.");
        }
        if (!rep.ok) throw erreur(rep.status);
        return rep;
    }

    async function verifier() {
        const fiche = await (await requete()).json();
        if (!fiche.id || fiche.capabilities?.completion_chat === false)
            throw new Error("Mistral 5 Flash indisponible pour le récit.");
    }

    function envoyer(base, stream) {
        const config = base.generationConfig || {};
        const messages = [{ role: "system", content: base.systemInstruction.parts.map(p => p.text).join("\n") }];
        for (const { role, parts } of base.contents) {
            const contenu = parts.map(p => p.inline_data
                ? { type: "image_url", image_url: "data:" + p.inline_data.mime_type + ";base64," + p.inline_data.data }
                : { type: "text", text: p.text });
            messages.push({ role: role === "model" ? "assistant" : "user",
                content: contenu.length === 1 && contenu[0].type === "text" ? contenu[0].text : contenu });
        }
        return requete({
            model: modele, messages, stream, temperature: config.temperature,
            reasoning_effort: reflexion(config.thinkingConfig?.thinkingLevel ?? localStorage.getItem("ivalis_MJ_REFLEXION_MISTRAL")),
            response_format: config.responseMimeType === "application/json" ? { type: "json_object" } : undefined
        });
    }

    // Normaliser les morceaux pour la lecture progressive, les reprises et le relevé du jeu.
    function morceau(data) {
        if (data.error || data.type === "error") throw erreur(data.status || 502);
        const choix = data.choices?.[0];
        const contenu = (choix?.delta || choix?.message)?.content;
        const text = typeof contenu === "string" ? contenu :
            (contenu || []).filter(p => p.type === "text").map(p => p.text).join("");
        const u = data.usage;
        const pensees = u?.completion_tokens_details?.reasoning_tokens || 0;
        const usageMetadata = u && {
            promptTokenCount: u.prompt_tokens || 0, thoughtsTokenCount: pensees,
            candidatesTokenCount: Math.max(0, (u.completion_tokens || 0) - pensees),
            cachedContentTokenCount: u.num_cached_tokens ?? u.prompt_tokens_details?.cached_tokens ?? u.prompt_token_details?.cached_tokens ?? 0,
            totalTokenCount: u.total_tokens ?? (u.prompt_tokens || 0) + (u.completion_tokens || 0)
        };
        const finishReason = choix?.finish_reason === "length" ? "MAX_TOKENS" : choix?.finish_reason === "stop" ? "STOP" : "";
        return { candidates: [{ content: { parts: [{ text }] }, finishReason }], usageMetadata };
    }

    async function demanderJSON(corps, type) {
        const data = morceau(await (await envoyer(JSON.parse(corps), false)).json());
        if (data.usageMetadata) {
            window.ajouterTokens?.(data.usageMetadata.totalTokenCount);
            window.DEPENSES_IA?.noterAppoint?.(type, modele, data.usageMetadata);
        }
        return JSON.parse(data.candidates[0].content.parts[0].text);
    }

    window.MISTRAL_NARRATEUR = { modele, cle, reflexion, verifier, envoyer, morceau, demanderJSON };
})();
