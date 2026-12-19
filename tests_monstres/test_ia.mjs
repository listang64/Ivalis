// Exécuter avec node --test tests_monstres/test_ia.mjs. Aucun accès réseau.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generer, prixGoogle, verifierCleFlux, plan, racesTest } from "../test_ia_api.js";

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

function simulerFlux(t, repondre) {
    globalThis.window = { jetonCompteIvalis: async () => "jeton-fictif" };
    t.after(() => { delete globalThis.window; });
    const temporiser = globalThis.setTimeout;
    t.mock.method(globalThis, "setTimeout", (f, ms) => temporiser(f, ms === 1500 ? 1 : ms));
    simuler(t, (url, opts) => {
        assert.equal(url, "https://ivalis-flux.widelorikeet5.chatgpt.site/v1/flux");
        assert.equal(opts.method, "POST");
        assert.equal(opts.credentials, "omit");
        assert.equal(opts.referrerPolicy, "no-referrer");
        assert.deepEqual(opts.headers, { "Content-Type": "text/plain;charset=UTF-8" });
        const { cle, jeton, ...demande } = JSON.parse(opts.body);
        assert.equal(jeton, "jeton-fictif");
        assert.equal(cle, "exemple");
        return repondre(demande);
    });
}

test("FLUX Fast et Quality conservent leurs dimensions et récupèrent le coût du suivi", async t => {
    const modes = [];
    simulerFlux(t, d => {
        if (d.action === "suivi") {
            assert.equal(d.id, "abc");
            return new Response(png, { headers: { "X-Flux-Cost": "3" } });
        }
        modes.push(d.mode);
        assert.deepEqual(d, { action: "generer", prompt: "Exemple", mode: d.mode, width: 1024, height: 1792 });
        return Response.json({ id: "abc" });
    });
    for (const id of ["fast","quality"]) {
        const r = await generer(id, "exemple", config, portrait, []);
        assert.equal(r.prix.usd, .03);
        assert.equal(r.blob.type, "image/png");
    }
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

test("FLUX reprend un téléchargement sans renvoyer le prompt ni relancer la génération", async t => {
    let tache = {}, sauvegarde, envois = 0, suivis = 0;
    simulerFlux(t, d => {
        if (d.action === "generer") {
            envois++;
            return Response.json({ id: "id-1", cost: 5, polling_url: "https://api.us1.bfl.ai/v1/get_result" });
        }
        assert.equal(d.id, "id-1");
        assert.equal(d.action, "suivi");
        assert(!d.prompt && !d.images);
        if (++suivis === 1) {
            assert.equal(d.suivi, "https://api.us1.bfl.ai/v1/get_result");
            throw new TypeError("Failed to fetch");
        }
        if (suivis === 2) {
            assert.equal(d.suivi, undefined);
            return Response.json({ erreur: "bfl", statut: 404 }, { status: 502 });
        }
        if (suivis === 3) return Response.json({ status: "Generating" });
        if (suivis === 4) return Response.json({ erreur: "image" }, { status: 502 });
        return new Response(png);
    });
    const essai = () => generer("quality", "exemple", { ...config,
        commandeCreee: () => { sauvegarde = JSON.stringify(tache); } }, portrait, [], tache);
    await assert.rejects(essai(), /Téléchargement/);
    assert(!sauvegarde.includes("exemple") && !sauvegarde.includes("jeton"));
    tache = JSON.parse(sauvegarde);
    const resultat = await essai();
    assert.equal(resultat.blob.type, "image/png");
    assert.equal(resultat.prix.usd, .05);
    assert.equal(envois, 1);
    assert.equal(suivis, 5);
});

test("FLUX ne relance pas un envoi ambigu et ne bascule pas chez un autre fournisseur", async t => {
    let n = 0;
    simulerFlux(t, () => {
        n++;
        throw new TypeError("Failed to fetch");
    });
    await assert.rejects(generer("fast", "exemple", config, portrait, []), /Envoi non confirmé/);
    assert.equal(n, 1);
});

test("Vérifier la clé ne lance pas de génération et exige une session Ivalis", async t => {
    let n = 0;
    simulerFlux(t, d => {
        assert.deepEqual(d, { action: "credits" });
        n++;
        return Response.json({ ok: true });
    });
    await verifierCleFlux("exemple");
    window.jetonCompteIvalis = async () => "";
    await assert.rejects(verifierCleFlux("exemple"), /Reconnecte-toi/);
    await assert.rejects(generer("fast", "exemple", config, portrait, []), /compte Ivalis/);
    assert.equal(n, 1);
});

test("FLUX distingue la session du jeu, le refus de clé, le solde et une panne du service", async t => {
    let erreur;
    simulerFlux(t, () => Response.json({ ...erreur, detail: "DONNEE_PRIVEE" }, { status: 502 }));
    for (const [d, attendu] of [
        [{ erreur: "session" }, /compte non validé/],
        [{ erreur: "firebase" }, /clé n’a pas été envoyée/],
        [{ erreur: "bfl", statut: 401 }, /Clé Black Forest Labs refusée/],
        [{ erreur: "bfl", statut: 402 }, /Crédits Black Forest Labs insuffisants/],
        [{ erreur: "connexion" }, /ne répond pas/]
    ]) {
        erreur = d;
        await assert.rejects(verifierCleFlux("exemple"), e => {
            assert.match(e.message, attendu);
            assert.doesNotMatch(e.message, /DONNEE_PRIVEE/);
            if (d.statut !== 402) assert.doesNotMatch(e.message, /crédits/i);
            return true;
        });
    }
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

test("Les fiches du Grimoire complètent les races de création et suivent la description du héros", t => {
    globalThis.window = {
        DONNEES_RACES: [{ nom:"Humain" }, { nom:"Ethéré" }, { nom:"Gob" }],
        RACES_MONDE: [{ Nom:"Éthérés", Descriptif_Physique:"Yeux voilés" },
            { Nom:"Gobs", Descriptif_Physique:"Oreilles pointues" }, { Nom:"Peuple ajouté" }],
        traitsImposesRace: race => race === "Gob" ? "Peau verte" : "",
        promptPortraitIvalis: (...args) => args.join(" "),
        promptPionIvalis: () => "médaillon",
        CAMP_AVATARS: { promptImageCamp: (...args) => args.join(" ") },
        promptTenueDecrite: tenue => tenue,
        promptIllustrationRecit: (scene, refs) => ({ texte: scene + " " + refs[0].qui })
    };
    t.after(() => { delete globalThis.window; });
    const races = racesTest();
    assert.deepEqual(races.map(r => r.nom), ["Humain","Ethéré","Gob","Peuple ajouté"]);
    assert.equal(races[1].physique,"Yeux voilés");
    const etapes = plan({ description:"Tatouage bleu", race:races[2].nom, physique:races[2].physique,
        scene:"Au port", tenue:"Tunique", style:"Antique" });
    assert.match(etapes[0].prompt,/Tatouage bleu.*Antique/);
    for (const i of [0,2,3,4]) {
        assert.match(etapes[i].prompt,/Gob/);
        assert.match(etapes[i].prompt,/Oreilles pointues/);
        assert.match(etapes[i].prompt,/Peau verte/);
        assert.doesNotMatch(etapes[i].prompt,/Yeux voilés/);
    }
    assert.equal(etapes[1].prompt,"médaillon");
    assert.match(etapes[3].prompt,/Tunique/);
    assert.match(etapes[4].prompt,/Au port/);
});

test("GPT Image envoie et chiffre le récit en low même sur une série existante, sans changer FLUX", async t => {
    const scene = { ...portrait, nom:"Scène du récit", taille:"1792x1024", ratio:"16:9" };
    const tarifs = [];
    globalThis.window = { coutImageUSD: (...args) => { tarifs.push(args); return args[3] ? .017 : .0198; } };
    t.after(() => { delete globalThis.window; });
    const usage = { input_tokens: 1200, output_tokens: 200, input_tokens_details: { image_tokens: 1050 } };
    let essai = 0;
    simuler(t, (url,opt) => {
        assert.equal(url,"https://api.openai.com/v1/images/edits");
        assert.equal(opt.body.get("size"),"1792x1024");
        assert.equal(opt.body.get("quality"),"low");
        assert.equal(opt.body.getAll("image[]").length,1);
        return Response.json({ data:[{ b64_json:"YWJj" }], usage:essai++ ? usage : undefined });
    });
    const dessiner = () => generer("gpt","exemple",config,scene,[png]);
    assert.deepEqual((await dessiner()).prix, { usd:.0198, estime:true });
    assert.deepEqual((await dessiner()).prix, { usd:.017, estime:false });
    assert.deepEqual(tarifs,[null,usage].map(u => ["low","1792x1024","gpt-image-2",u,1]));
    assert.equal(scene.qualite,"medium");
});
