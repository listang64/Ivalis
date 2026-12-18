// Exécuter avec node --test tests_monstres/test_ia.mjs. Aucun accès réseau.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generer, prixGoogle } from "../test_ia_api.js";

const portrait = { nom: "Portrait", prompt: "Exemple", taille: "1024x1792", ratio: "9:16", qualite: "medium" };
const config = { flux: "bfl", credit: .01 };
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

test("Nano Banana 3 applique son propre barème, y compris le raisonnement", () => {
    const prix = prixGoogle({ promptTokenCount:2000, candidatesTokenCount:1100, thoughtsTokenCount:100,
        candidatesTokensDetails:[{ modality:"IMAGE", tokenCount:1000 }] });
    assert.equal(prix.estime,false);
    assert(Math.abs(prix.usd - .0345) < 1e-8);
    assert.deepEqual(prixGoogle(null), { usd: .0336, estime: true });
});

test("Le portrait Google cible directement Nano Banana 3, sans repli en cas de refus", async t => {
    let appels = 0;
    simuler(t, (url,opt) => {
        appels++;
        assert.equal(opt.method,"POST");
        assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent");
        assert.equal(opt.headers["x-goog-api-key"], "exemple");
        assert.equal(JSON.parse(opt.body).generationConfig.imageConfig.imageSize, "1K");
        return new Response(null, { status: 403 });
    });
    await assert.rejects(generer("nano", "exemple", config, portrait, []), /403/);
    assert.equal(appels, 1);
});
