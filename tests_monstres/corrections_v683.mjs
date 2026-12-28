// v683 — UN MODÈLE D'IMAGE REFUSÉ PAR OPENAI (403) : LE JEU PASSE AU SUIVANT PARTOUT, ET LA RAISON EST DITE.
// Lancer : node tests_monstres/corrections_v683.mjs
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";
import { generer } from "../test_ia_api.js";

const ok = l => console.log("  " + l.padEnd(90) + " OK");
const FLARE = "gpt-image-2.6-flare", SUNBURST = "gpt-image-2.6-sunburst", DEUX = "gpt-image-2";
const VERIFIER = { error: { message: "Your organization must be verified to use the model `x`. secret-org", code: null } };
const PROJET = { error: { message: "Project `proj_secret` does not have access to model `x`", code: "model_not_found" } };

await testerEnPartie(async ({ p, wait }) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    const envois = [];
    await p.route("https://api.openai.com/**", r => {
        const q = r.request();
        if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
        const json = (status, corps) => r.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(corps) });
        if (q.url().includes("/models/")) return q.url().endsWith(DEUX) ? json(200, {}) : json(403, q.url().endsWith(FLARE) ? VERIFIER : PROJET);
        const modele = (q.postData() || "").match(/gpt-image-2(\.6-\w+)?/)[0]; envois.push(modele);
        return modele === DEUX ? json(200, { data: [{ url: "https://x.invalid/a.png" }] }) : json(403, VERIFIER);
    });
    await p.evaluate(() => {
        localStorage.setItem("ivalis_OPENAI_API_KEY", "test"); window.IMAGES.pret = () => true; window.IMAGES.deposer = async () => ({ url: "https://x.invalid/b.png" });
        window.televerserImageDetoureeIvalis = async () => "https://x.invalid/b.png"; window.__png = new Blob(["x"], { type: "image/png" });
    });
    // Ceux qui n'essayaient qu'un modèle, puis l'illustration du récit, qui s'arrêtait au premier refus.
    const essais = {
        "objet": () => window.dessinerObjet("une coupe", { openai: "test" }),
        "décor": () => window.genererImageBatiment("une forge"),
        "pion d'ennemi": () => window.fabriquerTokenIA({ description: "un loup" }).catch(() => ""),
        "avec une image jointe": async () => { const form = new FormData(); form.append("model", "gpt-image-2.6-flare"); form.append("image[]", window.__png, "a.png");
            return (await window.AGENTS_IA.fetchImage("https://api.openai.com/v1/images/edits", { ivalisAgent: "image-heros", method: "POST", body: form })).status; }
    };
    for (const [nom, essai] of Object.entries(essais)) {
        envois.length = 0;
        const rendu = await p.evaluate(essai);
        assert.deepEqual(envois, [FLARE, SUNBURST, DEUX], nom);
        if (nom !== "pion d'ennemi") assert(rendu, nom);
    }
    ok("objet, décor, pion, retouche : Flare et Sunburst refusés, GPT Image 2 dessine");

    await p.evaluate(() => document.querySelector("#images-verifier").click()); await wait(500);
    const acces = await p.evaluate(() => document.querySelector("#images-acces").textContent);
    assert.match(acces, /Flare : OpenAI demande de vérifier ton organisation.*Sunburst : le projet de ta clé n’a pas accès à ce modèle.*GPT Image 2.*accessible/);
    assert.doesNotMatch(acces, /secret/);
    ok("le bouton d'accès dit pourquoi OpenAI refuse");
});
{
    const { readFileSync } = await import("node:fs"), { runInNewContext } = await import("node:vm");
    const window = {}; runInNewContext(readFileSync(new URL("../agents_ia.js", import.meta.url), "utf8"), { window, document: { getElementById: () => null } });
    globalThis.AGENTS_IA = window.AGENTS_IA;
    const etape = { nom: "Portrait", prompt: "x", taille: "1024x1792" };
    for (const [corps, attendu] of [[VERIFIER, /vérifier ton organisation/], [PROJET, /projet de ta clé/], [{ error: { message: "secret" } }, /^Accès au modèle refusé \(403\)\.$/]]) {
        globalThis.fetch = async () => Response.json(corps, { status: 403 });
        await assert.rejects(generer("flare", "test", {}, etape, []), e => attendu.test(e.message) && !/secret/.test(e.message));
    }
    ok("Test IA dit pourquoi OpenAI refuse, sans recopier son message");
    const recit = readFileSync(new URL("../illustrations_recit.js", import.meta.url), "utf8");
    assert.doesNotMatch(recit, /statut === 403\) throw/); assert.match(recit, /statut === 403 \|\| statut === 404/);
}
console.log("\nTOUS LES CONTRÔLES PASSENT");
