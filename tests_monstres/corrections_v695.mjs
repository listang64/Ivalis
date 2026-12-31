// v695 — LES RACES : UN BOUTON PAR RACE, UN SEUL DESCRIPTIF POUR TOUTES LES IA.
// Lancer : node tests_monstres/corrections_v695.mjs   (CAPTURES=dossier : des images)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { testerEnPartie } from "./partie_simulee.mjs";

const lire = nom => readFileSync(new URL("../" + nom, import.meta.url), "utf8");
const ok = l => console.log("  " + l.padEnd(90) + " OK");
const LONG = "Félin <b>massif</b> & \"noble\". " + "Pelage tacheté, crinière épaisse. ".repeat(20) + "Deux crocs en sabre.";

{
    // Les IA qui créent des PNJ : le descriptif entier (il était coupé à 220 lettres).
    const code = lire("ia_master.js").match(/function texteRacesAvecAllure[\s\S]*?\n\}/)[0];
    const texte = new Function(code + "; return texteRacesAvecAllure;")()([{ Nom: "Vargen", Descriptif_Physique: LONG }, { Nom: "Gob" }]);
    assert.equal(texte, `- Vargen : ${LONG}\n- Gob`);
    ok("création des PNJ : le descriptif part en entier");
}

await testerEnPartie(async ({ p, wait, erreurs }) => {
    const cap = async nom => { if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/v695_${nom}.png` }); };
    const clic = sel => p.evaluate(s => document.querySelector(s).click(), sel);
    const boutons = () => p.$$eval("#boutons-races .bouton-race", l => l.map(b => b.firstChild.textContent));
    const ouvrir = nom => p.evaluate(n => [...document.querySelectorAll("#boutons-races .bouton-race")].find(b => b.firstChild.textContent === n).click(), nom);
    const popup = () => p.evaluate(() => { const d = document.querySelector("#descriptif-race"); return d && { ouvert: d.open, titre: d.querySelector("h2").textContent,
        descriptif: d.querySelector("#race-descriptif").value, place: d.querySelector("#race-place").value, champs: d.querySelectorAll("textarea").length,
        supprimer: !d.querySelector("[data-geste=supprimer]").hidden, message: d.querySelector("p").textContent }; });

    await p.evaluate(() => {
        window.__docs["Monde_Races/V"] = { Nom: "Vargens", Descriptif_Physique: "ancien texte", Place_Monde: "ancienne place" };
        window.__docs["Monde_Races/S"] = { Nom: "Satyre", Descriptif_Physique: "Cornes de bouc", Place_Monde: "" };
        window.__docs["Monde_Races/E"] = { Nom: "Éthérés", Descriptif_Physique: "Sans yeux", Place_Monde: "" };
        window.verifierMdpParametres = async () => true; window.GRIMOIRE_PARAMETRES.ouvrir();
    });
    await wait(1800);
    await p.fill("#grimoire-mdp-param", "rune"); await clic("#grimoire-param-deverrouiller"); await wait(1200);
    await clic("#grimoire-param-races"); await wait(1800);
    assert.deepEqual(await boutons(), ["Ankylar", "Éthérés", "Gob", "Humain", "Ondari", "Ophior", "Satyre", "Vargens"]);
    assert.equal(await p.locator("#etape-gestion-races table").count(), 0);
    await cap("liste");
    ok("un bouton par race : les fiches, et les races jouables qui n'en ont pas, sans doublon");

    await p.locator("#boutons-races .bouton-race", { hasText: "Vargens" }).click(); await wait(300);
    assert.deepEqual(await popup(), { ouvert: true, titre: "Vargens", descriptif: "ancien texte", place: "ancienne place", champs: 2, supprimer: false, message: "" });
    assert.match(await p.locator("#race-place + small").textContent(), /en jeu par trois IA : la création des ennemis en combat, leurs noms et allures, et le bestiaire/);   // (v696)
    await p.fill("#race-descriptif", LONG); await cap("popup");
    for (const [nom, width, height] of [["ipad", 820, 1180], ["telephone", 844, 390]]) {
        await p.setViewportSize({ width, height }); await wait(200); await cap(nom);
        await p.locator("#descriptif-race [type=submit]").scrollIntoViewIfNeeded();
        assert.ok(await p.evaluate(() => { const r = document.querySelector("#descriptif-race [type=submit]").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }), nom);
    }
    await p.setViewportSize({ width: 1280, height: 920 });
    await p.evaluate(() => { window.confirm = () => false; });
    await p.keyboard.press("Escape"); await clic("[data-geste=retour]"); await wait(100);
    assert.equal((await popup()).descriptif, LONG);
    ok("le pop-up : descriptif, puis place dans le monde ; un texte non enregistré n'est pas perdu");

    await p.evaluate(() => { window.confirm = () => true; window.__ecrits = []; });
    await clic("#descriptif-race [type=submit]"); await wait(400);
    assert.deepEqual(await p.evaluate(() => window.__ecrits), [{ chemin: "Monde_Races/V", data: { Nom: "Vargens", Descriptif_Physique: LONG, Place_Monde: "ancienne place", Image_Reference: "" } }]);
    assert.equal(await popup(), null);
    const combat = await p.evaluate(() => window.contexteEnnemisIvalis(1));
    assert.ok(combat.includes("Deux crocs en sabre.") && combat.includes("PLACE DANS LE MONDE : ancienne place"));
    assert.ok((await p.evaluate(() => window.descriptifRacePNJ("Vargen"))).includes("Deux crocs en sabre."));
    ok("enregistré : les IA du combat, du bestiaire et des PNJ ont aussitôt le nouveau texte");

    await ouvrir("Humain");
    const humain = await popup();
    assert.match(humain.descriptif, /^Peuple le plus répandu/); assert.match(humain.place, /Arcaï/); assert.match(humain.message, /Texte de départ/);
    await p.fill("#race-descriptif", "Humains au nez droit."); await clic("#descriptif-race [type=submit]"); await wait(400);
    assert.deepEqual((await boutons()).filter(n => n === "Humain"), ["Humain"]);
    ok("un champ vide montre le texte de départ du jeu ; l'enregistrer crée la fiche");

    const prompts = await p.evaluate(async () => {
        localStorage.setItem("ivalis_OPENAI_API_KEY", "x"); globalThis.IMAGES.pret = () => true;
        // Seul le texte envoyé compte : le jeu attendrait 50 s entre ses essais, le banc n'attend pas.
        const envoye = race => new Promise(r => {
            window.fetch = async (u, o) => { if (String(u).includes("api.openai.com")) r(JSON.parse(o.body).prompt); throw new Error("arrêt du banc"); };
            window.genererPortraitHeros({ race, genre: "Femme", age: "30 ans" }).catch(() => {});
        });
        return [await envoye("Humain"), await envoye("Vargen")];
    });
    assert.equal(prompts.length, 2);
    assert.ok(prompts[0].includes("Humains au nez droit.") && prompts[1].includes("Deux crocs en sabre."));
    ok("portrait d'un héros : le descriptif part, pour les Humains aussi");

    await ouvrir("Satyre"); assert.equal((await popup()).supprimer, true);
    await clic("[data-geste=supprimer]"); await wait(400);
    assert.ok(!(await boutons()).includes("Satyre"));
    await p.evaluate(() => { window.prompt = () => " Dryade "; window.ajouterRace(); });
    assert.equal((await popup()).titre, "Dryade");
    await p.fill("#race-descriptif", "Peau d'écorce."); await clic("#descriptif-race [type=submit]"); await wait(400);
    assert.ok((await boutons()).includes("Dryade"));
    ok("ajouter une race, et supprimer une race qui n'est pas jouable");
    assert.deepEqual(erreurs, []);
});
