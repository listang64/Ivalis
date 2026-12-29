// v689 — TEST IA : L'ONGLET « CARTE DE COMBAT ». La scène et le style se changent, le style est celui du jeu.
// Lancer : node tests_monstres/corrections_v689.mjs   (CAPTURES=dossier : des images)
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

const ok = l => console.log("  " + l.padEnd(100) + " OK");
const STYLE = "Gravure vue de dessus, sans grille.";

await testerEnPartie(async ({ p, wait, erreurs }) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    const envois = [];
    let refus = null;
    const image = await p.evaluate(() => {
        const c = document.createElement("canvas"); c.width = 1536; c.height = 1024;
        const x = c.getContext("2d"); x.fillStyle = "#8a7a55"; x.fillRect(0, 0, 1536, 1024); x.fillStyle = "#3b5"; x.fillRect(200, 200, 500, 400);
        return c.toDataURL("image/png").split(",")[1];
    });
    await p.route("https://api.openai.com/**", r => {
        if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
        envois.push(JSON.parse(r.request().postData()));
        if (refus) return r.fulfill({ status: refus, headers: cors, contentType: "application/json", body: JSON.stringify({ error: { message: "Rejected by the safety system." } }) });
        return r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ data: [{ b64_json: image }], usage: { input_tokens: 300, output_tokens: 1000 } }) });
    });
    const lire = () => p.evaluate(() => ({ style: document.querySelector("#ia-style-carte").value, fige: document.querySelector("#ia-style-carte").disabled,
        etat: document.querySelector("#ia-etat-style").textContent, scene: document.querySelector("#ia-scene-carte").value,
        bouton: document.querySelector('#essai-ia [data-ia="lancer"]').textContent, bloque: document.querySelector('#essai-ia [data-ia="lancer"]').disabled,
        pied: document.querySelector('#essai-ia footer [role="status"]').textContent, legende: document.querySelector(".ia-carte .ia-cout").textContent,
        image: !!document.querySelector(".ia-carte .ia-image img"), base: window.__docs["Cerveau_IA/INST_7"]?.Contenu_Direct,
        nombre: Object.keys(window.__docs).filter(k => k.startsWith("Cerveau_IA/")).length }));
    const cliquer = s => p.evaluate(s => document.querySelector(s).click(), "#essai-ia " + s);

    await p.evaluate(style => {
        window.__docs["Cerveau_IA/INST_7"] = { ID_Instruction: "INST_7", Titre_Menu: "Style map créa", Contenu_Direct: style, Statut_Actif: "on" };
        window.__docs["Cerveau_IA/INST_8"] = { ID_Instruction: "INST_8", Titre_Menu: "Autre", Contenu_Direct: "Rien à voir", Statut_Actif: "on" };
        localStorage.setItem("ivalis_OPENAI_API_KEY", "cle-du-jeu");
        window.COMPTE_JOUEUR.admin = true;
        window.ouvrirTestIA();
    }, STYLE);
    await wait(700);
    await cliquer('[data-tab="carte"]'); await wait(400);
    let vu = await lire();
    assert.equal(vu.style, STYLE); assert.equal(vu.fige, false); assert(vu.scene.length > 100);
    assert.equal(vu.bouton, "Générer la carte"); assert.equal(vu.bloque, false); assert.match(vu.pied, /GPT 2\.5 Flare · qualité moyenne.*≈ .*\$/);
    ok("l'onglet montre la scène et le vrai style du jeu (Instructions IA), le modèle et le prix");
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/avant.png" });

    // Sans rien changer : rien n'est écrit. Puis le style change : il part dans la base et le jeu le lit.
    await p.locator("#ia-scene-carte").fill("Un pont de corde au-dessus d'un gouffre.");
    await p.locator("#ia-style-carte").fill("Aquarelle vue du ciel.");
    await p.locator('#essai-ia [data-ia="lancer"]').click(); await wait(900);
    vu = await lire();
    assert.equal(vu.base, "Aquarelle vue du ciel."); assert.equal(vu.nombre, 2); assert.match(vu.etat, /Enregistré/);
    assert.equal(await p.evaluate(() => window.lireStyleCarteCombat()), "Aquarelle vue du ciel.");
    ok("changer le style l'enregistre dans la même instruction : les vrais combats le lisent");

    const attendu = await p.evaluate(() => window.promptCarteCombat("Aquarelle vue du ciel.", { Description: "Un pont de corde au-dessus d'un gouffre." }));
    assert.equal(envois.length, 1);
    assert.deepEqual(envois[0], { model: "gpt-image-2.5-flare", prompt: attendu, n: 1, size: "1536x1024", quality: "medium", output_format: "png", moderation: "low" });
    assert(vu.image); assert.match(vu.legende, /GPT 2\.5 Flare · qualité moyenne · .*\$.*Télécharger/);
    ok("une seule image, avec le même prompt, le même modèle et le même format que le vrai combat");
    if (process.env.CAPTURES) {
        await p.screenshot({ path: process.env.CAPTURES + "/apres.png" });
        await p.setViewportSize({ width: 390, height: 844 }); await wait(300);
        await p.screenshot({ path: process.env.CAPTURES + "/telephone.png" });
        await p.setViewportSize({ width: 1194, height: 834 });
    }
    await cliquer('[data-ia="zoom-carte"]'); await wait(200);
    assert(await p.evaluate(() => document.querySelector(".ia-zoom").open)); await cliquer('[data-ia="reduire"]');
    ok("un clic sur la carte l'agrandit");

    // Un style vidé n'efface pas celui du jeu.
    await p.locator("#ia-style-carte").fill("");
    await p.locator("#ia-scene-carte").focus(); await wait(300);
    vu = await lire();
    assert.equal(vu.base, "Aquarelle vue du ciel."); assert.equal(vu.bloque, true); assert.match(vu.etat, /garde l’ancien/);
    await p.locator("#ia-style-carte").fill("Aquarelle vue du ciel.");
    ok("un style vide n'est pas enregistré et ne lance rien");

    refus = 400;
    await cliquer('[data-ia="lancer"]'); await wait(700);
    vu = await lire();
    assert.equal(envois.length, 2); assert.match(vu.legende, /400.*safety system/); assert.equal(vu.bloque, false);
    ok("un refus d'OpenAI est expliqué, sans nouvelle tentative payante");

    // La base ne répond pas : le style de secours ne prend jamais la place du vrai.
    await cliquer('[data-tab="reglages"]');
    await p.evaluate(() => { window.__lire = window.ESSAI_CARTE.lireStyle; window.ESSAI_CARTE.lireStyle = async () => { throw new Error("hors ligne"); }; });
    await cliquer('[data-tab="carte"]'); await wait(300);
    vu = await lire(); assert.equal(vu.fige, true); assert.match(vu.etat, /illisible/); assert.equal(vu.base, "Aquarelle vue du ciel.");
    ok("base injoignable : le style est figé, rien n'est écrasé");

    // Les autres onglets n'ont pas bougé.
    await cliquer('[data-tab="flare"]');
    assert.deepEqual(await p.evaluate(() => [document.querySelector(".ia-carte").hidden, document.querySelector(".ia-galerie").hidden, document.querySelector('#essai-ia [data-ia="lancer"]').textContent]), [true, false, "Générer 5 images"]);
    assert.deepEqual(erreurs, []);
    ok("les autres onglets marchent comme avant, aucune erreur");
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
