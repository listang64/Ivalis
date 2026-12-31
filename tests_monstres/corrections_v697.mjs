// v697 — L'IMAGE DE RÉFÉRENCE D'UNE RACE, JOINTE AUX DESSINS AVEC SON DESCRIPTIF.
// Lancer : node tests_monstres/corrections_v697.mjs   (CAPTURES=dossier : des images)
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

const ok = l => console.log("  " + l.padEnd(90) + " OK");

await testerEnPartie(async ({ p, wait, erreurs }) => {
    const cap = async nom => { if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/v697_${nom}.png` }); };
    const clic = sel => p.evaluate(s => document.querySelector(s).click(), sel);
    const boutons = () => p.$$eval("#boutons-races .bouton-race", l => l.map(b => [...b.childNodes].map(n => n.textContent).join(" / ")));
    const ouvrir = nom => p.evaluate(n => [...document.querySelectorAll("#boutons-races .bouton-race")].find(b => b.firstChild.textContent === n).click(), nom);
    const fiche = id => p.evaluate(i => window.__docs["Monde_Races/" + i], id);
    const gestes = () => p.evaluate(() => window.__cloud.splice(0));
    const visible = sel => p.locator(sel).isVisible();
    const enregistrer = async () => { await clic("#descriptif-race [type=submit]"); await wait(500); };

    await p.evaluate(() => {
        // Les noms du Grimoire ont leur article.
        window.__docs["Monde_Races/V"] = { Nom: "Les Vargens", Descriptif_Physique: "Félins tachetés.", Place_Monde: "Les clans." };
        window.__docs["Monde_Races/H"] = { Nom: "Les humains", Descriptif_Physique: "Nez droit.", Place_Monde: "Partout." };
        window.__docs["Monde_Races/E"] = { Nom: "Les Éthérés", Descriptif_Physique: "Sans yeux.", Place_Monde: "" };
        for (const c of ["CLOUD_NAME", "API_KEY", "API_SECRET"]) localStorage.setItem("ivalis_CLOUDINARY_" + c, "essai");
        localStorage.setItem("ivalis_OPENAI_API_KEY", "x");
        // Cloudinary et OpenAI simulés : ce qui est déposé, supprimé, demandé.
        window.__cloud = []; window.__dessins = []; window.__refus = false; window.__alertes = [];
        window.alert = t => window.__alertes.push(t);
        const c = Object.assign(document.createElement("canvas"), { width: 200, height: 300 }), g = c.getContext("2d");
        g.fillStyle = "#a63"; g.fillRect(0, 0, 200, 300); g.fillStyle = "#222"; g.fillRect(60, 60, 20, 20); g.fillRect(120, 60, 20, 20);
        window.__png = c.toDataURL("image/png");
        let n = 0;
        const vrai = window.fetch;
        window.fetch = async (u, o = {}) => {
            u = String(u);
            if (/api\.cloudinary\.com.*upload$/.test(u)) { window.__cloud.push("dépôt " + o.body.get("folder")); return Response.json({ secure_url: `https://res.cloudinary.com/essai/image/upload/v1/Races/r${++n}.png` }); }
            if (/api\.cloudinary\.com.*destroy$/.test(u)) { window.__cloud.push("retrait " + o.body.get("public_id")); return Response.json({}, { status: window.__refus ? 401 : 200 }); }
            if (u.includes("api.openai.com")) {
                const f = o.body instanceof FormData, lu = k => f ? o.body.get(k) : JSON.parse(o.body)[k];
                window.__dessins.push({ geste: u.split("/").pop(), prompt: lu("prompt"), taille: lu("size"), images: f ? [...o.body.getAll("image[]"), ...o.body.getAll("image")].map(b => b.name + " " + b.type) : [] });
                return Response.json({ error: { message: "arrêt du banc" } }, { status: 400 });
            }
            return vrai(u, o);
        };
        window.verifierMdpParametres = async () => true; window.GRIMOIRE_PARAMETRES.ouvrir();
    });
    await p.route("**res.cloudinary.com/**/Races/**", async r => r.fulfill({ contentType: "image/png", headers: { "Access-Control-Allow-Origin": "*" }, body: Buffer.from((await p.evaluate(() => window.__png)).split(",")[1], "base64") }));
    await wait(1800);
    await p.fill("#grimoire-mdp-param", "rune"); await clic("#grimoire-param-deverrouiller"); await wait(1200);
    await clic("#grimoire-param-races"); await wait(1800);

    assert.deepEqual(await boutons(), ["Ankylar / à compléter", "Gob / à compléter", "Les Éthérés", "Les humains", "Les Vargens", "Ondari / à compléter", "Ophior / à compléter"]);
    ok("« Les Vargens » et « Vargen » : la même race, un seul bouton");
    await p.evaluate(() => window.chargerRacesDuMonde());
    const monde = await p.evaluate(() => ({ noms: window.peuplesDuMonde().map(r => r.nom), nommes: window.racesNommeesDans("une guerrière vargen").map(r => r.nom), defaut: window.sansRacesEtrangeresCombatRP("un orc", "").texte,
        peuple: window.peupleDuVisuelCombatRP("Vargen", "") }));
    assert.deepEqual(monde, { noms: ["Vargens", "humains", "Éthérés", "Ankylars", "Gobs", "Ondaris", "Ophiors"], nommes: ["Vargens"], defaut: monde.defaut, peuple: "Vargens" });
    assert.match(monde.defaut, /humain/);
    ok("en combat aussi : le peuple est reconnu, sans doublon");

    // Sans image : rien ne change.
    await ouvrir("Les Vargens"); await wait(100);
    assert.equal(await visible(".image-de-race img"), false); assert.equal(await visible("[data-geste=retirer]"), false);
    assert.match(await p.locator(".image-de-race small").innerText(), /portraits des héros, portraits des PNJ, pions des ennemis[\s\S]*ennemis, noms et allures, bestiaire, PNJ préparés, fiches des PNJ, nouvelle recrue/);
    const dessiner = () => p.evaluate(async () => {
        window.__dessins = [];
        await window.genererPortraitHeros({ race: "Vargen", genre: "Femme", age: "30 ans" }).catch(() => {});
        await window.portraitPnjFaconAvatar("Une forgeronne", "Vargen", null, null);
        await window.fabriquerTokenIA({ description: window.descriptionDuPionCombatRP({ Peuple: "Vargens", Description: "un garde" }), races: ["Vargens"] });
        return window.__dessins;
    });
    for (const x of await dessiner()) { assert.equal(x.geste, "generations"); assert.ok(x.prompt.includes("Félins tachetés.") && !x.prompt.includes("IMAGE DE RÉFÉRENCE DE LA RACE")); }
    ok("sans image : les dessins partent comme avant, avec le descriptif");

    const fichier = async () => ({ name: "vargen.png", mimeType: "image/png", buffer: Buffer.from((await p.evaluate(() => window.__png)).split(",")[1], "base64") });
    await p.setInputFiles("#race-image", await fichier()); await wait(200);
    assert.equal(await visible(".image-de-race img"), true); assert.deepEqual(await gestes(), []);
    await cap("popup");
    for (const [nom, width, height] of [["ipad", 820, 1180], ["telephone", 844, 390]]) { await p.setViewportSize({ width, height }); await wait(200); await cap(nom); }
    await p.setViewportSize({ width: 1280, height: 920 });
    await enregistrer();
    assert.deepEqual(await gestes(), ["dépôt Races"]);
    assert.match((await fiche("V")).Image_Reference, /\/Races\/r1\.png$/);
    ok("une image choisie : montrée tout de suite, déposée à l'enregistrement");

    for (const x of await dessiner()) {
        assert.equal(x.geste, "edits"); assert.deepEqual(x.images, ["race.jpg image/jpeg"]);
        assert.ok(x.prompt.includes("Félins tachetés.") && /l'image jointe n°1 montre l'anatomie de la race Vargen/.test(x.prompt) && !x.prompt.includes("there is no reference"), x.prompt);
    }
    const tenue = await p.evaluate(async () => { window.__dessins = [];
        await window.genererPortraitHeros({ race: "Vargen", genre: "Femme", age: "30 ans", style: "Lorica", imageArmureReference: "https://res.cloudinary.com/essai/image/upload/v1/Races/tenue.png" }).catch(() => {}); return window.__dessins[0]; });
    assert.deepEqual(tenue.images, ["tenue.png image/png", "race.jpg image/jpeg"]);
    assert.ok(tenue.prompt.includes("la tenue montrée sur l'image jointe n°1 (Lorica)") && tenue.prompt.includes("l'image jointe n°2 montre l'anatomie"));
    ok("héros, PNJ, pions des ennemis : l'image part avec le descriptif, à son rang après la tenue");

    await ouvrir("Les Vargens"); await wait(100);
    await p.setInputFiles("#race-image", await fichier()); await enregistrer();
    assert.deepEqual(await gestes(), ["dépôt Races", "retrait Races/r1"]);
    assert.match((await fiche("V")).Image_Reference, /\/Races\/r2\.png$/);
    ok("changer l'image : l'ancienne est supprimée de Cloudinary");

    await ouvrir("Les Vargens"); await p.fill("#race-descriptif", "Félins rayés."); await enregistrer();
    assert.deepEqual(await gestes(), []); assert.match((await fiche("V")).Image_Reference, /r2\.png$/);
    ok("changer seulement le texte garde l'image");

    await p.evaluate(() => { window.__refus = true; });
    await ouvrir("Les Vargens"); await clic("[data-geste=retirer]"); await enregistrer();
    assert.deepEqual(await gestes(), ["retrait Races/r2"]); assert.equal((await fiche("V")).Image_Reference, "");
    assert.match((await p.evaluate(() => window.__alertes)).join(), /pas pu être supprimée/);
    ok("retirer l'image ; un refus de Cloudinary est annoncé");

    // Une fiche en trop pour la même race (possible en v695 et v696) se supprime ; une race jouable, non.
    await p.evaluate(() => { window.__refus = false; window.__docs["Monde_Races/RACE_vargen"] = { Nom: "Vargen", Descriptif_Physique: "Doublon.", Image_Reference: "https://res.cloudinary.com/essai/image/upload/v1/Races/d.png" }; window.chargerBoutonsRaces(); });
    await wait(300);
    assert.deepEqual((await boutons()).filter(b => /vargen/i.test(b)), ["Les Vargens / en double", "Vargen / en double"]);
    await ouvrir("Vargen"); await clic("[data-geste=supprimer]"); await wait(400);
    assert.deepEqual(await gestes(), ["retrait Races/d"]);
    assert.deepEqual((await boutons()).filter(b => /vargen/i.test(b)), ["Les Vargens"]);
    await ouvrir("Les Vargens"); assert.equal(await visible("[data-geste=supprimer]"), false);
    ok("une race en double se supprime, avec son image");
    assert.deepEqual(erreurs, []);
});
