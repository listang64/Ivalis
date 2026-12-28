// v684 — TEST IA PREND LA CLÉ OPENAI DU JEU ; UN REFUS INCONNU MONTRE LE MESSAGE D'OPENAI SANS RIEN DE PRIVÉ.
// Lancer : node tests_monstres/corrections_v684.mjs   (CAPTURES=dossier : deux images)
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

const ok = l => console.log("  " + l.padEnd(90) + " OK");

await testerEnPartie(async ({ p, wait }) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    const cles = [];
    await p.route("https://api.openai.com/**", r => {
        const q = r.request();
        if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
        cles.push([q.headers().authorization, JSON.parse(q.postData()).model]);
        return r.fulfill({ status: 403, headers: cors, contentType: "application/json", body: JSON.stringify({ error: { message: "Region closed for org-abc123, proj_xyz, sk-proj-12ab and moi@exemple.fr." } }) });
    });
    await p.evaluate(async () => {
        const { sauverCles } = await import("./cles_test_ia.js?v=1");
        await sauverCles(localStorage.getItem("ID_JOUEUR_COURANT") || "hors-compte", { fournisseur: "bfl", openai: "ancienne-cle", bfl: "flux-perso" });
        localStorage.removeItem("ivalis_OPENAI_API_KEY"); window.confirm = () => true; window.COMPTE_JOUEUR.admin = true;
        window.ouvrirTestIA();
    });
    await wait(900);
    const lire = () => p.evaluate(() => ({ champ: !!document.querySelector("#essai-ia #openai"), cle: document.querySelector("#ia-cle-openai").textContent,
        flux: document.querySelector("#essai-ia #flux").value, bouton: document.querySelector('#essai-ia [data-ia="lancer"]').disabled, pied: document.querySelector('#essai-ia footer [role="status"]').textContent }));
    const onglet = id => p.evaluate(id => document.querySelector(`#essai-ia [data-tab="${id}"]`).click(), id);
    let vu = await lire();
    assert.equal(vu.champ, false); assert.match(vu.cle, /Aucune clé.*Clés API/); assert.equal(vu.flux, "flux-perso");
    await onglet("flare"); vu = await lire();
    assert.equal(vu.bouton, true); assert.match(vu.pied, /clé OpenAI du jeu/);
    ok("sans clé dans le jeu : OpenAI est bloqué, l'ancienne clé de Test IA ne sert plus, FLUX reste");

    await p.evaluate(() => localStorage.setItem("ivalis_OPENAI_API_KEY", "cle-du-jeu"));
    await onglet("reglages"); vu = await lire(); assert.match(vu.cle, /La clé du jeu est utilisée/);
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/test_ia.png" });
    await onglet("flare"); assert.equal((await lire()).bouton, false);
    await p.evaluate(() => document.querySelector('#essai-ia [data-ia="lancer"]').click()); await wait(2500);
    assert(cles.length >= 1); assert(cles.every(([a, m]) => a === "Bearer cle-du-jeu" && m === "gpt-image-2.6-flare"), JSON.stringify(cles));
    ok("avec la clé du jeu : Flare part avec elle");

    const texte = await p.evaluate(() => document.querySelector("#essai-ia").innerText);
    assert.match(texte, /OpenAI répond « Region closed for/); assert.doesNotMatch(texte, /abc123|xyz|12ab|exemple\.fr/);
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/refus.png" });
    ok("un refus inconnu montre le message d'OpenAI, sans clé, compte, projet ni adresse");
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
