// v685 — TEST IA : GPT IMAGE 2.5 (FLARE ET SUNBURST) À LA PLACE DE 2.6, AVEC SES PRIX.
// Lancer : node tests_monstres/corrections_v685.mjs   (CAPTURES=dossier : une image)
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";
import { MODELES } from "../test_ia_api.js";

const ok = l => console.log("  " + l.padEnd(90) + " OK");
const TROIS = ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "gpt-image-2"];
assert.deepEqual(Object.values(MODELES).filter(m => m.cle === "openai" && !m.archive).map(m => m.modele), TROIS);

await testerEnPartie(async ({ p, wait }) => {
    const prix = await p.evaluate(modeles => modeles.map(m => [["low", "1024x1024"], ["low", "1024x1792"], ["low", "1792x1024"], ["high", "1024x1024"]]
        .map(([q, t]) => Math.round((window.coutImageUSD(q, t, m, null, 0) - .002) * 1e4) / 1e4)), TROIS);
    assert.deepEqual(prix[0], [.0059, .0047, .0047, .0527]); assert.deepEqual(prix[1], prix[0]);
    assert.deepEqual(prix[2].slice(0, 3), [.006, .005, .005]); assert(prix[2][3] > prix[0][3] * 3.5);
    ok("les prix : « low » comme GPT Image 2, « high » environ quatre fois moins cher");

    await p.evaluate(() => { localStorage.setItem("ivalis_OPENAI_API_KEY", "test"); window.COMPTE_JOUEUR.admin = true; window.ouvrirTestIA(); }); await wait(900);
    const onglets = await p.evaluate(() => [...document.querySelectorAll("#essai-ia > nav [data-tab]")].filter(b => !b.hidden).map(b => b.textContent.trim()));
    assert.deepEqual(onglets.slice(1, 4), ["GPT 2.5 Flare", "GPT 2.5 Sunburst", "GPT Image 2"]);
    const texte = await p.evaluate(() => document.querySelector("#essai-ia").textContent);
    assert.doesNotMatch(texte, /2\.6/); assert.match(texte, /GPT 2\.5 Flare ≈.*GPT 2\.5 Sunburst ≈.*GPT Image 2 ≈/);
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/v685.png" });
    ok("Test IA : les onglets 2.5 à côté de GPT Image 2, plus rien sur 2.6");
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
