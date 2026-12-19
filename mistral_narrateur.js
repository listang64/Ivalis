// Client Mistral commun au récit et aux assistants du jeu.
(() => {
    const modele = "mistral-5-flash";
    const cle = () => (localStorage.getItem("ivalis_MISTRAL_API_KEY") || "").trim();
    const niveaux = Object.freeze({ low: "Basse · Low", high: "Élevée · High", max: "Maximale · Max" });
    const reflexion = valeur => Object.hasOwn(niveaux, valeur) ? valeur : "low";
    const lireReflexion = () => reflexion(localStorage.getItem("ivalis_MJ_REFLEXION_MISTRAL"));
    const reglerReflexion = valeur => localStorage.setItem("ivalis_MJ_REFLEXION_MISTRAL", reflexion(valeur));

    // Avant le premier enregistrement distinct, reprendre le choix déjà utilisé par le joueur.
    const lireReflexionPlume = () => reflexion(localStorage.getItem("ivalis_PLUME_REFLEXION_MISTRAL") ?? lireReflexion());
    const reglerReflexionPlume = valeur => localStorage.setItem("ivalis_PLUME_REFLEXION_MISTRAL", reflexion(valeur));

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

    async function requete(corps, signal) {
        const token = cle();
        if (!token) throw new Error("Renseigne la clé Mistral dans Paramètres > Clés API.");
        const headers = { Authorization: "Bearer " + token };
        if (corps) headers["Content-Type"] = "application/json";
        const chemin = corps ? "chat/completions" : "models/" + modele;
        const limite = AbortSignal.timeout(corps ? 180000 : 15000);
        const annulation = signal && AbortSignal.any ? AbortSignal.any([signal, limite]) : signal || limite;
        let rep;
        try {
            rep = await fetch("https://api.mistral.ai/v1/" + chemin, {
                method: corps ? "POST" : "GET", headers, body: JSON.stringify(corps),
                redirect: "error", credentials: "omit", referrerPolicy: "no-referrer",
                cache: "no-store", signal: annulation
            });
        } catch {
            signal?.throwIfAborted();
            throw new Error("Mistral 5 Flash · Connexion impossible ou délai dépassé.");
        }
        if (!rep.ok) {
            const refus = erreur(rep.status);
            if (rep.status === 400 || rep.status === 422) {
                // L'API peut citer le texte soumis. Ne conserver que le motif reconnu.
                const detail = await rep.text().catch(() => "");
                if (/reasoning[_ -]?effort|reasoning mode/i.test(detail)) refus.motif = "reflexion";
                else if (/context[_ -]?(length|window|limit)|too (many tokens|long)|max[_ -]?tokens|token limit/i.test(detail)) refus.motif = "longueur";
                else if (/invalid model|model[_ -]?(not found|unavailable)|unknown model|model .*does not exist/i.test(detail)) refus.motif = "modele";
                else if (/content[_ -]?(filter|policy)|moderation|safety/i.test(detail)) refus.motif = "contenu";
                else if (/messages?\[|invalid (messages?|role)|roles? must/i.test(detail)) refus.motif = "messages";
            }
            throw refus;
        }
        return rep;
    }

    async function verifier() {
        const fiche = await (await requete()).json();
        if (!fiche.id || fiche.capabilities?.completion_chat === false)
            throw new Error("Mistral 5 Flash indisponible pour le récit.");
    }

    // Les déclarations des outils du jeu utilisent des types en majuscules.
    function schema(obj) {
        if (Array.isArray(obj)) return obj.map(schema);
        if (!obj || typeof obj !== "object") return obj;
        return Object.fromEntries(Object.entries(obj).map(([k, v]) =>
            [k, k === "type" && typeof v === "string" ? v.toLowerCase() : schema(v)]));
    }

    function envoyer(base, stream, signal) {
        const config = base.generationConfig || {};
        const messages = [];
        const systeme = base.systemInstruction?.parts?.map(p => p.text).join("\n");
        if (systeme) messages.push({ role: "system", content: systeme });
        for (const { role, parts } of base.contents) {
            const contenu = parts.map(p => {
                const image = p.inline_data || p.inlineData;
                return image ? { type: "image_url", image_url: "data:" + (image.mime_type || image.mimeType) + ";base64," + image.data }
                    : { type: "text", text: p.text };
            });
            messages.push({ role: role === "model" ? "assistant" : "user",
                content: contenu.length === 1 && contenu[0].type === "text" ? contenu[0].text : contenu });
        }
        const choix = base.toolConfig?.functionCallingConfig;
        const outils = (base.tools || []).flatMap(t => t.functionDeclarations || [])
            .filter(f => !choix?.allowedFunctionNames?.length || choix.allowedFunctionNames.includes(f.name))
            .map(f => ({ type: "function", function: { ...f, parameters: schema(f.parameters) } }));
        return requete({
            model: modele, messages, stream, temperature: config.temperature, max_tokens: config.maxOutputTokens,
            reasoning_effort: reflexion(config.thinkingConfig?.thinkingLevel ?? (stream ? lireReflexion() : "low")),
            response_format: config.responseMimeType === "application/json" ? { type: "json_object" } : undefined,
            tools: outils.length ? outils : undefined,
            tool_choice: outils.length ? (choix?.mode === "ANY" ? "any" : "auto") : undefined
        }, signal);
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
        const parts = (choix?.message?.tool_calls || []).map(({ function: f }) => ({
            functionCall: { name: f.name, args: typeof f.arguments === "string" ? JSON.parse(f.arguments) : f.arguments }
        }));
        if (text || !parts.length) parts.push({ text });
        return { candidates: [{ content: { parts }, finishReason }], usageMetadata };
    }

    async function demanderJSON(corps, type) {
        const data = morceau(await (await envoyer(JSON.parse(corps), false)).json());
        if (data.usageMetadata) {
            window.ajouterTokens?.(data.usageMetadata.totalTokenCount);
            window.DEPENSES_IA?.noterAppoint?.(type, modele, data.usageMetadata);
        }
        return JSON.parse(data.candidates[0].content.parts[0].text);
    }

    async function lireAppoint(rep, usage) {
        const data = morceau(await rep.json());
        if (data.usageMetadata) window.DEPENSES_IA?.noterAppoint?.(usage, modele, data.usageMetadata);
        return data;
    }

    // Dire et Faire sont une seule génération de texte, sans outils ni plafond
    // de sortie imposé au raisonnement. Seul un refus HTTP explicite permet
    // un deuxième essai avec les paramètres par défaut du même modèle.
    async function recrire(systeme, passage, signal) {
        const messages = [{ role: "system", content: systeme }, { role: "user", content: passage }];
        const motifs = {
            reflexion: "niveau de réflexion refusé",
            longueur: "texte et contexte trop longs",
            modele: "modèle indisponible",
            contenu: "contenu refusé",
            messages: "format du dialogue refusé"
        };
        let rep;
        for (const options of [{ reasoning_effort: lireReflexionPlume() }, {}]) {
            signal?.throwIfAborted();
            try {
                rep = await requete({ model: modele, messages, ...options }, signal);
                break;
            } catch (e) {
                const parametre = e.motif === "reflexion" || (e.statut === 400 && !e.motif);
                if (options.reasoning_effort && parametre) continue;
                if (e.statut !== 400 && e.statut !== 422) throw e;
                const cause = motifs[e.motif] || "demande de réécriture refusée";
                throw new Error(`Mistral 5 Flash · ${cause} (${e.statut}). Ton brouillon est conservé.`);
            }
        }
        const data = await lireAppoint(rep, "plume");
        if (data.usageMetadata) window.ajouterTokens?.(data.usageMetadata.totalTokenCount);
        const choix = data.candidates[0];
        if (choix.finishReason === "MAX_TOKENS") throw new Error("Réponse incomplète. Ton brouillon est conservé.");
        return choix.content.parts.map(p => p.text || "").join("").replace(/\*+/g, "").trim();
    }

    // Les assistants consomment les mêmes parties structurées que le livre.
    // Ne jamais réémettre une commande en cas de réponse ambiguë.
    window.cleMistral = cle;
    window.fetchMistral = async (usage, corps, options = {}) => {
        const base = typeof corps === "string" ? JSON.parse(corps) : corps;
        try {
            const rep = await envoyer(base, false, options.signal);
            return Response.json(await lireAppoint(rep, usage));
        } catch (e) {
            if (!e.statut) throw e;
            return Response.json({ error: { message: e.message, code: e.statut } }, { status: e.statut });
        }
    };
    window.MISTRAL_NARRATEUR = { modele, cle, niveaux, reflexion, lireReflexion, reglerReflexion, lireReflexionPlume, reglerReflexionPlume, verifier, envoyer, morceau, demanderJSON, recrire };
})();
