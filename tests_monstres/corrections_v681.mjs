// v681 — LES IMAGES PASSENT À GPT IMAGE 2.6 (FLARE ET SUNBURST) : RÉGLAGES DES IA, BOUTON D'ACCÈS, COMPARATEUR, PRIX.
// Lancer : node tests_monstres/corrections_v681.mjs   (CAPTURES=dossier : deux images)
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { testerEnPartie } from "./partie_simulee.mjs";

const racine = new URL("../", import.meta.url);
const ok = l => console.log("  " + l.padEnd(90) + " OK");
// (v686) 2.5 par défaut, 2.6 en fin de liste.
const FLARE = "gpt-image-2.5-flare", SUNBURST = "gpt-image-2.5-sunburst", LES_26 = ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"];

for (const f of readdirSync(racine).filter(f => f.endsWith(".js")))
    assert.doesNotMatch(readFileSync(new URL(f, racine), "utf8"), /input_fidelity|gpt-image-1|tailleImage/, f);
ok("plus aucune trace des modèles arrêtés, ni du réglage que les nouveaux refusent");

await testerEnPartie(async ({ p, wait }) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    const envois = [], fiches = [];
    await p.route("https://api.openai.com/**", r => {
        const q = r.request(), url = q.url();
        if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
        if (url.includes("/models/")) { fiches.push(url.split("/").pop()); return r.fulfill({ status: url.endsWith(SUNBURST) ? 403 : 200, headers: cors, contentType: "application/json", body: "{}" }); }
        const corps = JSON.parse(q.postData()); envois.push(corps);
        // Flare introuvable pour cette clé : le jeu passe au suivant.
        if (corps.model === FLARE) return r.fulfill({ status: 404, headers: cors, contentType: "application/json", body: '{"error":{"code":"model_not_found"}}' });
        return r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: '{"data":[{"url":"https://x.invalid/a.png"}]}' });
    });
    await p.evaluate(() => { localStorage.setItem("ivalis_OPENAI_API_KEY", "test"); window.COMPTE_JOUEUR.admin = true; });

    // Un choix d'un modèle arrêté, encore dans la base, retombe sur Flare ; Sunburst choisi passe devant.
    assert.deepEqual(await p.evaluate(({ SUNBURST }) => {
        window.AGENTS_IA.appliquer({ Agents: { "image-pnj": { modele: "gpt-image-1.5", effort: "low" }, "image-recit": { modele: SUNBURST } } });
        return [window.AGENTS_IA.lire("image-pnj"), window.AGENTS_IA.modelesImage("image-recit")[0].model, window.AGENTS_IA.lire("image-heros").modele];
    }, { SUNBURST }), [{ modele: FLARE, effort: "low" }, SUNBURST, FLARE]);
    ok("Flare par défaut partout ; Sunburst au choix ; un ancien choix arrêté devient Flare");

    // Les prix : le relevé d'OpenAI d'abord, sinon l'estimation.
    const prix = await p.evaluate(LES_26 => ["gpt-image-2", ...LES_26].flatMap(m => [
        window.coutImageUSD("low", "1024x1024", m, null, 0), window.coutImageUSD("low", "1024x1792", m, null, 0), window.coutImageUSD("low", "1024x1024", m, { input_tokens: 0, output_tokens: 823 })]), LES_26);
    [.008, .007, .02469, .027, .022, .02469, .027, .022, .02469].forEach((x, i) => assert(Math.abs(prix[i] - x) < 1e-9, `${i} : ${prix[i]}`));
    ok("les prix : une image « low » en 2.6 coûte environ quatre fois celle de GPT Image 2");

    // Les Réglages des IA.
    await p.evaluate(() => { window.verifierMdpParametres = async () => true; window.GRIMOIRE_PARAMETRES.ouvrir(); });
    await wait(1800); await p.fill("#grimoire-mdp-param", "x"); await p.evaluate(() => document.querySelector("#grimoire-param-deverrouiller").click()); await wait(1000);
    await p.evaluate(() => document.querySelector("#grimoire-param-narrateur").click()); await wait(1200);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('[data-agent="image-heros"] [data-champ="modele"] option')].map(o => o.value)), [FLARE, SUNBURST, "gpt-image-2", ...LES_26]);
    await p.locator("#images-verifier").click(); await wait(500);
    assert.deepEqual(fiches.sort(), ["gpt-image-2", FLARE, SUNBURST, ...LES_26]); assert.equal(envois.length, 0);
    assert.match(await p.locator("#images-acces").innerText(), /Flare : accessible\. .*Sunburst : accès refusé\. .*GPT Image 2.*accessible/);
    if (process.env.CAPTURES) {
        await p.screenshot({ path: process.env.CAPTURES + "/reglages1.png" });
        await p.locator('[data-agent="image-heros"]').scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.CAPTURES + "/reglages2.png" });
    }
    ok("les réglages : les deux modèles au choix, et un bouton qui vérifie l'accès sans rien dessiner");

    // Le comparateur.
    await p.evaluate(() => window.ouvrirTestIA()); await wait(800);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#essai-ia > nav [data-tab]")].filter(b => !b.hidden).map(b => b.dataset.tab)), ["reglages", "flare", "sunburst", "gpt", "fast", "quality", "carte"]);
    assert.match(await p.locator("#ia-prix-scene").innerText(), /Flare ≈ .*Sunburst ≈ .*GPT Image 2 ≈/);
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/comparateur.png" });
    ok("Test IA : Flare, Sunburst et GPT Image 2 côte à côte, avec leur prix");
    await p.evaluate(() => document.querySelector('[data-ia="fermer"]').click());

    // Un vrai chemin du jeu : Flare d'abord, le suivant s'il manque.
    await p.evaluate(() => { window.IMAGES.pret = () => true; return window.fabriquerTokenIA({ description: "un loup" }).catch(() => ""); });
    assert.deepEqual(envois.map(c => [c.model, c.quality, c.size]), [[FLARE, "low", "1024x1024"], [SUNBURST, "low", "1024x1024"]]);
    ok("un pion : Flare d'abord, Sunburst s'il manque");
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
