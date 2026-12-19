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

test("FLUX reprend un téléchargement sans renvoyer le prompt ni la clé au stockage", async t => {
    const tache = {};
    let envois = 0, suivis = 0, lectures = 0;
    const temporiser = globalThis.setTimeout;
    t.mock.method(globalThis, "setTimeout", (f, ms) => temporiser(f, ms === 1500 ? 1 : ms));
    t.mock.method(globalThis, "fetch", async (url, opts) => {
        if (url === "https://cdn.example/portrait") {
            assert.equal(opts.redirect, "follow");
            assert.equal(opts.credentials, "omit");
            assert.equal(opts.headers, undefined);
            if (++lectures === 1) throw new TypeError("Failed to fetch");
            return new Response(Uint8Array.from([137,80,78,71]), { headers: { "Content-Type": "application/octet-stream" } });
        }
        assert.equal(opts.redirect, "error");
        assert.equal(opts.headers["x-key"], "test");
        if (opts.method === "POST") {
            envois++;
            return Response.json({ id: "id-1", cost: 5, polling_url: "https://api.us1.bfl.ai/v1/get_result" });
        }
        if (++suivis === 1) throw new TypeError("Failed to fetch");
        if (suivis === 2) {
            assert.equal(url, "https://api.bfl.ai/v1/get_result?id=id-1");
            return new Response("", { status: 404 });
        }
        return Response.json({ state: "Ready", result: { sample: "https://cdn.example/portrait" } });
    });
    const essai = () => generer("quality", "test", config, portrait, [], tache);
    await assert.rejects(essai(), /Téléchargement/);
    const resultat = await essai();
    assert.equal(resultat.blob.type, "image/png");
    assert.equal(resultat.prix.usd, .05);
    assert.equal(envois, 1);
    assert.equal(lectures, 2);
});

test("FLUX ne relance pas un envoi ambigu et ne bascule pas chez un autre fournisseur", async t => {
    let n = 0;
    simuler(t, url => {
        assert.equal(url, "https://api.bfl.ai/v1/flux-3.1-image");
        n++;
        throw new TypeError("Failed to fetch");
    });
    await assert.rejects(generer("fast", "test", config, portrait, []), /Envoi.*crédits/);
    assert.equal(n, 1);
});

test("Le relais ne reçoit aucune clé si son empreinte ne correspond pas au code local", async t => {
    simuler(t, (url, opts) => {
        assert.equal(url, "http://127.0.0.1:31624/etat");
        assert.deepEqual(opts.headers, {});
        return Response.json({ empreinte: "autre" });
    });
    await assert.rejects(generer("fast", "test", { ...config, relais: "exemple" }, portrait, []), /Code temporaire/);
});

test("Galerie de test · deux générations remplacent le même fichier Cloudinary", async t => {
    const { publierCase } = await import("../galerie_test_ia.js");
    const emplacements = [];
    globalThis.IMAGES = { pret: () => true, deposer: async (blob, options) => {
        emplacements.push(options.remplacer);
        return { url: "https://cdn.example/q_auto,f_auto/v" + emplacements.length + "/" + options.remplacer };
    } };
    t.after(() => { delete globalThis.IMAGES; });
    const emplacement = crypto.randomUUID();
    const premiere = { blob: png, emplacement }, seconde = { blob: png, emplacement };
    await publierCase(premiere);
    await publierCase(premiere);
    await publierCase(seconde);
    await assert.rejects(publierCase({ blob: png, emplacement: "../autre" }), /invalide/);
    assert.deepEqual(emplacements, Array(2).fill("Ivalis/Tests-IA/" + emplacement));
    assert.notEqual(premiere.cloud, seconde.cloud);
});
