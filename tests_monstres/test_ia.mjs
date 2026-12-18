// Exécuter avec node --test tests_monstres/test_ia.mjs. Aucun accès réseau.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generer, chercherNanoBanana3, prixGoogle } from "../test_ia_api.js";

const portrait = { nom: "Portrait", prompt: "Exemple", taille: "1024x1792", ratio: "9:16", qualite: "medium" };
const config = { google: "gemini-3-pro-image", flux: "bfl", credit: .01 };
const png = new Blob(["abc"], { type: "image/png" });
function simuler(t, action) {
    t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(options.ivalisUsage, "test-images");
        assert.equal(options.redirect, "error");
        return action(url, options);
    });
}

test("GPT Image 2 garde la taille de création et les deux références du rhabillage", async t => {
    const corps = [];
    simuler(t, (url, opt) => {
        assert.match(url, /^https:\/\/api\.openai\.com\/v1\/images\//);
        corps.push(typeof opt.body === "string" ? JSON.parse(opt.body) : opt.body);
        return new Response(null, { status: 401 });
    });
    for (const refs of [[], [png,png]]) await assert.rejects(generer("gpt", "exemple", config,
        refs.length ? { ...portrait, taille: "1024x1536" } : portrait, refs), /401/);
    assert.deepEqual(corps[0], { prompt: "Exemple", size: "1024x1792", n: 1, moderation: "low",
        output_format: "png", quality: "medium", model: "gpt-image-2" });
    assert.equal(corps[1].get("size"), "1024x1536");
    assert.equal(corps[1].getAll("image[]").length, 2);
});

test("FLUX direct envoie le mode et les dimensions, et refuse de transmettre la clé hors BFL", async t => {
    const modes = [];
    simuler(t, (url, opt) => {
        assert.equal(url, "https://api.bfl.ai/v1/flux-3.1-image");
        const body = JSON.parse(opt.body);
        modes.push(body.mode);
        assert.equal(body.width,1024);
        assert.equal(body.height,1792);
        return Response.json({ id:"abc", polling_url:"https://bfl.ai.example.org/result" });
    });
    for (const id of ["fast","quality"]) await assert.rejects(generer(id, "exemple", config, portrait, []), /refusée/);
    assert.deepEqual(modes,["fast","quality"]);
});

test("Google distingue la sortie image du texte et du raisonnement", () => {
    const prix = prixGoogle({ promptTokenCount:2000, candidatesTokenCount:1100, thoughtsTokenCount:100,
        candidatesTokensDetails:[{ modality:"IMAGE", tokenCount:1000 }] }, config.google);
    assert.equal(prix.estime,false);
    assert(Math.abs(prix.usd - .1264) < 1e-8);
    assert.equal(prixGoogle(null,config.google).estime,true);
    assert.equal(prixGoogle({}, "modele-inconnu"),null);
});

test("La recherche de Nano Banana 3 ne choisit pas un modèle différent", async t => {
    let trouve = false;
    simuler(t, (url,opt) => {
        assert.equal(opt.method,"GET");
        assert(!url.includes("exemple"));
        return Response.json({models: [{name:"models/gemini-3-pro-image",displayName: trouve ? "Nano Banana 3" : "Nano Banana Pro"}]});
    });
    await assert.rejects(chercherNanoBanana3("exemple"), /introuvable/);
    trouve = true;
    assert.equal(await chercherNanoBanana3("exemple"), "gemini-3-pro-image");
});
