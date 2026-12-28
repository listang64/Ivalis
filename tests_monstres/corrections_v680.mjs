// v680 — LE JOURNAL DES DÉPENSES : UNE LIGNE PAR APPEL D'IA (AGENT, MODÈLE, RÉFLEXION, COÛT), ET LE BOUTON POUR LE VIDER.
// PLUS AUCUN DESSIN DE TECHNIQUE. Lancer : node tests_monstres/corrections_v680.mjs   (CAPTURES=dossier : une image)
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { testerEnPartie } from "./partie_simulee.mjs";

const racine = new URL("../", import.meta.url);
const lire = nom => readFileSync(new URL(nom, racine), "utf8");
const ok = l => console.log("  " + l.padEnd(90) + " OK");

{
    assert(!existsSync(new URL("illustration_competence.js", racine)));
    const code = Object.fromEntries(readdirSync(racine).filter(f => /\.(js|html)$/.test(f)).map(f => [f, lire(f)]));
    for (const [f, s] of Object.entries(code)) assert.doesNotMatch(s, /illustrerCompetence|annulerIllustration|image-competence|illustration_competence/, f);
    assert.match(code["competences.js"], /data\.URL_Image \? `<div class="illustration-carte-hd"/);
    ok("les dessins de techniques sont partis ; une image déjà faite reste sur sa carte");
    // Chaque demande d'image nomme son agent.
    for (const [f, s] of Object.entries(code)) {
        if (/^(test_ia|depenses_ia)/.test(f)) continue;
        const n = (s.match(/await (?:fetch|window\.AGENTS_IA\.fetchImage)\((?:urlOpenAI|"https:\/\/api\.openai\.com\/v1\/images)/g) || []).length;
        const agents = [...s.matchAll(/ivalisAgent: "([^"]+)"/g)].map(m => m[1]);
        assert.equal(agents.length, n, f);
        for (const a of agents) assert(s.includes(`("${a}")`) && code["agents_ia.js"].includes(`["${a}"`), `${f} : ${a}`);
    }
    ok("chaque demande d'image dit quel agent la fait");
}

await testerEnPartie(async ({ p, wait }) => {
    const reponse = { choices: [{ message: { content: "Bien." }, finish_reason: "stop" }], usage: { prompt_tokens: 1000, completion_tokens: 300, total_tokens: 1300, num_cached_tokens: 200, completion_tokens_details: { reasoning_tokens: 100 } } };
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    let casse = false;
    await p.route("https://api.mistral.ai/**", r => r.fulfill({ status: r.request().method() === "OPTIONS" ? 204 : 200, headers: cors, contentType: "application/json",
        body: JSON.stringify(casse ? { choices: [{ message: { tool_calls: [{ function: { name: "x", arguments: "{coupé" } }] } }] } : reponse) }));
    await p.route("https://api.openai.com/**", r => r.fulfill({ status: r.request().method() === "OPTIONS" ? 204 : 200, headers: cors, contentType: "application/json",
        body: JSON.stringify({ data: [{ b64_json: "" }], usage: { input_tokens: 100, output_tokens: 1000, input_tokens_details: { text_tokens: 100, image_tokens: 0 } } }) }));
    await p.evaluate(() => {
        localStorage.setItem("ivalis_MISTRAL_API_KEY", "test"); localStorage.setItem("ivalis_DEPENSES_TVA", "non");
        localStorage.setItem("ivalis_TAUX_USD_EUR", JSON.stringify({ taux: 1, date: "2026-12-28", releve: Date.now() }));
        // La base : les relevés et le compteur commun ; un ancien relevé, d'avant la v680.
        const vide = { appels: 0, envoyes: 0, recus: 0, reflexion: 0, cache: 0, coutUSD: 0 };
        window.__base = { lignes: [{ id: "T0", date: "2026-11-20T10:00:00Z", Timestamp: 1, lancePar: "Ben", modele: "gemini-3.8-flash", reflexion: "high", taux: 1, totalEUR: .03, totalUSD: .03,
            narrateur: { ...vide, appels: 1, envoyes: 9000, recus: 500, coutUSD: .01 }, aides: { ...vide, appels: 4, envoyes: 4000, recus: 200, coutUSD: .02 }, combat: vide, images: { nombre: 0, coutUSD: 0, detail: [] } }], compteur: { tours: 1, totalEUR: .03 } };
        window.DEPOT_DEPENSES_MJ = {
            ecrire: async l => { window.__base.lignes.push(JSON.parse(JSON.stringify(l))); window.__base.compteur.tours++; window.__base.compteur.totalEUR += l.totalEUR; },
            lire: async () => structuredClone(window.__base),
            effacer: async () => { if (window.__refus) throw new Error("refus"); window.__base = { lignes: [], compteur: { tours: 0, totalEUR: 0 } }; }
        };
        window.AGENTS_IA.appliquer({ Agents: { casting: { modele: "mistral-5-nano", effort: "max" }, "image-pnj": { effort: "high" } } });
        window.__corps = { contents: [{ role: "user", parts: [{ text: "Bonjour" }] }] };
    });

    // --- Un tour du MJ : le narrateur, une IA d'appoint, une image, une réponse illisible.
    casse = true;
    await p.evaluate(async () => {
        window.__tour = window.DEPENSES_IA.debutTour({ modele: "mistral-5-flash", reflexion: "low" });
        await window.fetchMistral("recit", window.__corps, { agent: "annonces" }).catch(() => {});
    });
    casse = false;
    const ligne = await p.evaluate(async () => {
        window.DEPENSES_IA.noterNarrateur(null, "mistral-5-flash", { promptTokenCount: 5000, candidatesTokenCount: 400, thoughtsTokenCount: 0 }, "low");
        await window.fetchMistral("recit", window.__corps, { agent: "casting" });
        await fetch("https://api.openai.com/v1/images/generations", { ivalisAgent: "image-pnj", method: "POST", body: JSON.stringify({ model: "gpt-image-2", quality: "high", size: "1024x1024" }) });
        return window.DEPENSES_IA.finTour(window.__tour, { extrait: "La porte grince." });
    });
    assert.deepEqual(ligne.appels.map(a => [a.agent, a.modele, a.effort]), [["annonces", "mistral-5-flash", "low"], ["narrateur", "mistral-5-flash", "low"], ["casting", "mistral-5-nano", "max"], ["image-pnj", "gpt-image-2", "high"]]);
    const proche = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} au lieu de ${b}`);
    proche(ligne.appels[1].coutUSD, (5000 * .21 + 400 * .60) / 1e6);
    proche(ligne.appels[2].coutUSD, (800 * .105 + 200 * .0125 + 300 * .30) / 1e6);
    proche(ligne.appels[3].coutUSD, (100 * 5 + 1000 * 30) / 1e6);
    proche(ligne.totalUSD, ligne.appels.reduce((s, a) => s + a.coutUSD, 0));
    assert.equal(ligne.appels[0].sansUsage, true);
    ok("un tour : chaque appel avec son agent, son modèle, son effort et son coût, même coupé");

    // --- Hors d'un tour ; la fenêtre l'affiche aussitôt.
    await p.evaluate(async () => { await window.MISTRAL_NARRATEUR.recrire("s", "p"); window.verifierMdpParametres = async () => true; window.GRIMOIRE_PARAMETRES.ouvrir(); });
    await wait(1800);
    await p.fill("#grimoire-mdp-param", "rune");
    await p.evaluate(() => document.querySelector("#grimoire-param-deverrouiller").click()); await wait(1200);
    await p.evaluate(() => document.querySelector("#grimoire-param-depenses").click()); await wait(1800);
    const lignes = await p.evaluate(() => [...document.querySelectorAll("#depenses-mj-contenu tbody tr")].map(tr => tr.innerText.replace(/[\s\u202f\u00a0]+/g, " ").trim()));
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/depenses.png" });
    assert.equal(lignes.length, 10, lignes.join("\n"));
    assert.match(lignes[0], /Hors réponse du MJ/); assert.match(lignes[1], /^Dire et Faire Mistral 5 Flash bas 1 000 200 en cache 300 dont réflexion 100 0,000\d €$/);
    assert.match(lignes[2], /Réponse du MJ · Ben « La porte grince/);
    assert.match(lignes[3], /^Annonces Mistral 5 Flash bas réponse coupée, tokens inconnus inconnu$/);
    assert.match(lignes[4], /^Narrateur Mistral 5 Flash bas 5 000 400 /); assert.match(lignes[5], /^Casting Mistral 5 Nano maximal 1 000 /);
    assert.match(lignes[6], /^Image : Portraits des PNJ GPT Image 2 qualité élevée 1024x1024 — — 0,031 €$/);
    assert.match(lignes[8], /^Narrateur Gemini 3\.8 Flash élevé 9 000 500 /); assert.match(lignes[9], /^IA d'appoint \(4 appels\) — — 4 000 200 /);
    ok("la fenêtre : une ligne par appel, sous sa réponse ; les anciens relevés restent lisibles");

    // --- Vider.
    const vider = p.getByRole("button", { name: "Vider le journal et remettre à zéro" });
    assert(await vider.isVisible());
    await p.evaluate(() => { window.__refus = true; window.__alertes = []; window.alert = m => window.__alertes.push(m); });
    await vider.click(); await wait(300);
    assert.deepEqual(await p.evaluate(() => [window.__alertes.length, window.__base.lignes.length]), [1, 3]);
    await p.evaluate(async () => { window.__refus = false; await window.fetchMistral("recit", window.__corps, { agent: "titres" }); });
    await vider.click(); await wait(300);
    assert.deepEqual(await p.evaluate(async () => { await window.DEPENSES_HORS_TOUR.fermer(); return [window.__base.lignes.length, document.querySelectorAll("#depenses-mj-contenu tbody tr").length, document.querySelectorAll(".depenses-carte")[3].innerText.includes("0,00")]; }), [0, 0, true]);
    ok("vider : tout repart de zéro pour tout le monde, rien ne revient après coup ; un refus se voit");

    // --- La page se ferme avant la fin du relevé : il attend sur l'appareil.
    assert.deepEqual(await p.evaluate(async () => {
        await window.fetchMistral("recit", window.__corps, { agent: "titres" });
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage.getItem("ivalis_DEPENSES_MJ_ATTENTE")).map(l => l.appels.map(a => a.agent).join());
    }), ["titres"]);
    ok("un relevé pas encore rangé survit à la fermeture de la page");
});
console.log("\nTOUS LES CONTRÔLES PASSENT");
