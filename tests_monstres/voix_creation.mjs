// (v655) LA VOIX DU PERSONNAGE, À LA CRÉATION. Nico : « quand on crée un nouveau personnage, un bouton Voix. Dedans, pouvoir
// choisir sa voix d'origine ou une voix pré-enregistrée, qu'on peut modifier à souhait. Et quand on enregistre, ça enregistre
// les paramètres de voix pour ce personnage. » Le micro et la base sont simulés ; ce qui sort du filtre est mesuré.
import assert from "node:assert/strict";
import fs from "node:fs";
import { VOIX } from "../voix_moteur.js";
import { testerEnPartie } from "./partie_simulee.mjs";
import { microEssai } from "./voix_essai.mjs";

const dire = (...m) => console.log(" ", ...m);
const pres = (a, b, ecart, quoi) => assert(Math.abs(a / b - 1) <= ecart, `${quoi} : ${a} au lieu de ${b}`);
const lire = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const OUTIL = lire("grimoire_creation.js").match(/\.\/synthese_vocale\.js\?v=\d+/)[0], MOTEUR = lire("synthese_vocale.js").match(/\.\/voix_moteur\.js\?v=\d+/)[0];
const [, medee, , charon] = VOIX.map((v) => v.reglages);

await testerEnPartie(async ({ p, wait }) => {
    p.setDefaultTimeout(6000);
    const envois = []; await p.route("https://api.cloudinary.com/**", (r) => { envois.push(r.request().url()); return r.abort(); });
    await microEssai(p, 120);
    await p.evaluate(() => { for (const k of ["OPENAI_API_KEY", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) localStorage.setItem("ivalis_" + k, "essai"); });

    // Un nouveau héros, jusqu'à la double page de ses champs où attend le bouton.
    const geste = (dataset) => p.evaluate((dataset) => window.GRIMOIRE_CREATION.agir({ dataset }), dataset);
    const classe = (nom) => p.evaluate((nom) => (window.CLASSES_CACHE || window.CLASSES_PAR_DEFAUT).find((c) => c.nom === nom).id, nom);
    const devant = (cle) => p.waitForFunction((cle) => { const g = window.GRIMOIRE, i = g.indexDe(window.GRIMOIRE_CREATION.page(cle)); return i > 0 && g.pageFlip().getState() === "read" && !g.defileEnCours() && [i, i + 1].includes(g.pageFlip().getCurrentPageIndex()); }, cle);
    const jusquAuBouton = async () => {
        await p.evaluate(() => window.GRIMOIRE_CREATION.commencer()); await wait(1200);
        await geste({ ca: "race", race: "Humain", genre: "Femelle" }); await wait(1200);
        await geste({ ca: "classe", classe: await classe("Inquisiteur") }); await devant("form1-g"); await geste({ ca: "tourner" }); await devant("form2-g");
    };
    const ouvrir = async () => { await p.click('[data-ca="voix"]'); await devant("voix-g"); await p.waitForSelector("#synthese-garder"); };
    const partie = () => p.waitForFunction(() => !document.querySelector(".page-voix"));       // la double page est sortie du livre
    const donner = async () => { await p.click("#synthese-garder"); await devant("form2-g"); await partie(); return [await p.textContent("#creation-voix-choisie"), await p.evaluate(() => window.VOIX_TEMP)]; };
    const valeur = (c) => p.inputValue("#synthese-tirette-" + c), choisie = () => p.evaluate(() => [...document.querySelectorAll(".carte-voix.choisie")].map((c) => c.dataset.cle).join());
    // Ce qui sort vraiment du filtre, sur un tour de boucle entier (la voix d'essai ondule) : sa hauteur.
    const sort = () => p.evaluate(async ({ OUTIL, MOTEUR }) => {
        const S = (await import(OUTIL)).etat(), { mesurerVoix } = await import(MOTEUR), l = S.lecture, musique = document.getElementById("musique-ambiance").muted; if (!l) return { boucle: false, musique, micro: !!S.prise };
        const n = new AudioWorkletNode(S.ctx, "ivalis-prise"), t = []; n.port.onmessage = (e) => t.push(...e.data.t); l.sortie.connect(n).connect(S.ctx.destination);
        await new Promise((ok) => setTimeout(ok, l.duree * 1000)); n.disconnect(); return Math.round(mesurerVoix(Float32Array.from(t), S.ctx.sampleRate)?.hauteur || 0);
    }, { OUTIL, MOTEUR });

    // La voix d'origine, tant qu'on ne choisit rien.
    await jusquAuBouton(); assert.equal(await p.textContent("#creation-voix-choisie"), "Ta voix d'origine");
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/voix-bouton.png" });
    await ouvrir(); assert.equal(await choisie(), "nature");
    assert.deepEqual(await p.evaluate(() => [".page-voix .carte-voix", ".page-voix .tirette-synthese"].map((s) => document.querySelectorAll(s).length)), [5, 0]);   // (rien à retoucher sans extrait)
    assert.deepEqual(await donner(), ["Ta voix d'origine", null]);
    // Une voix pré-enregistrée, modifiée.
    await ouvrir(); await p.click("#synthese-voix-medee"); assert.equal(await choisie(), "medee"); assert.deepEqual([await valeur("hauteur"), await valeur("rauque")], ["178", "40"]);
    assert.match(await p.textContent("#synthese-note"), /Enregistre un extrait pour l'entendre/);
    await p.locator("#synthese-tirette-hauteur").fill("150"); await p.click("#synthese-origine"); assert.equal(await valeur("hauteur"), "178"); await p.locator("#synthese-tirette-hauteur").fill("200");
    assert.deepEqual(await donner(), ["Médée, retouchée", { base: "medee", reglages: { ...medee, hauteur: 200 } }]);
    dire("sa voix d'origine, ou une voix toute prête et ses tirettes : gardée pour ce héros");

    // Rouverte : on la retrouve. S'enregistrer, puis s'entendre : dans cette voix, dans la sienne, dans la sienne retouchée.
    await ouvrir(); assert.deepEqual([await choisie(), await valeur("hauteur")], ["medee", "200"]);
    await p.click("#synthese-enregistrer"); await wait(2600); await p.click("#synthese-arreter"); await wait(500); assert.match(await p.textContent("#synthese-note"), /tourne en boucle/);
    await p.click("#synthese-voix-medee"); await wait(600); const f = [await sort()];
    await p.click("#synthese-voix-nature"); await wait(500); f.push(await sort()); pres(Number(await valeur("hauteur")), 120, 0.04, "ma voix mesurée"); assert.equal(await p.textContent("#synthese-tirettes .titre-encart-parametres"), "Affiner ta voix");
    if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + "/voix-la-mienne.png" });
    await p.locator("#synthese-tirette-hauteur").fill("95"); await wait(500); f.push(await sort());
    dire("mon extrait (120 Hz) dans Médée poussée à 200 Hz, tel quel, puis ma voix baissée à 95 Hz :", f); [200, 120, 95].forEach((hz, i) => pres(f[i], hz, 0.07, "la boucle"));
    // La page tournée pendant la boucle : tout se tait, la double page s'en va, rien n'a été donné au héros.
    await p.evaluate(() => window.GRIMOIRE.allerALaPage(window.GRIMOIRE.indexDe(window.GRIMOIRE_CREATION.page("form1-g")))); await partie();
    assert.deepEqual(await sort(), { boucle: false, musique: false, micro: false }); assert.equal((await p.evaluate(() => window.VOIX_TEMP)).base, "medee");
    assert(await p.evaluate(() => window.__micros.length === 1 && window.__micros[0].getTracks().every((t) => t.readyState === "ended")));
    // Le micro ouvert, même chose ; puis ma voix retouchée, et Charon : ma voix mesurée les accompagne.
    await geste({ ca: "tourner" }); await devant("form2-g"); await ouvrir(); await p.click("#synthese-enregistrer"); await wait(500); await p.click('[data-ca="voix-revenir"]'); await partie();
    assert(await p.evaluate(() => window.__micros.length === 2 && window.__micros[1].getTracks().every((t) => t.readyState === "ended")));
    await ouvrir(); let [nom, voix] = await donner(); assert.deepEqual([nom, voix.base, voix.reglages.hauteur], ["Ta voix, retouchée", "nature", 95]);
    await ouvrir(); await p.click("#synthese-voix-charon"); [nom, voix] = await donner(); assert.equal(nom, "Charon, profonde et rocailleuse");
    pres(voix.origine.hauteur, 120, 0.04, "ma voix"); pres(voix.origine.gorge, 17.2, 0.06, "ma gorge"); assert.deepEqual(voix, { base: "charon", reglages: charon, origine: voix.origine });
    dire("ma voix, enregistrée sur l'appareil seulement, accompagne la sienne :", voix.origine);

    // Une autre classe : la voix reste. Le héros naît : la voix est sur sa fiche, et le jeu l'y relit.
    await geste({ ca: "classe", classe: await classe("Oracle") }); await wait(1500); assert.equal(await p.textContent("#creation-voix-choisie"), nom);
    const fiche = (ca) => p.evaluate(async (ca) => {
        const vraie = window.sauvegarderFichePersonnage; let donnees; document.getElementById("champ-nom").value = "Essai";
        const nee = new Promise((ok, ko) => { setTimeout(() => ko(new Error("le héros n'est pas né")), 5000); window.sauvegarderFichePersonnage = async (d, sansImage) => { donnees = d; const r = ca === "creer-vite" ? await vraie(d, sansImage) : { id: "X", url: "" }; ok(); return r; }; });
        window.GRIMOIRE_CREATION.agir({ dataset: { ca } }); await nee; window.sauvegarderFichePersonnage = vraie;
        const ecrit = (window.__ecrits || []).filter((e) => e.chemin.startsWith("Personnages/PERSO_")).at(-1); return { donnees: donnees.voix, ecrite: ecrit?.data.Voix, relue: ecrit && window.persoDocVersFront("X", ecrit.data).voix };
    }, ca);
    assert.deepEqual(await fiche("creer-vite"), { donnees: voix, ecrite: voix, relue: voix }); await wait(800);
    assert.deepEqual(await p.evaluate(() => (window.__ecrits || []).filter((e) => e.chemin.startsWith("Vocal_Config")).length), 0); assert.deepEqual(envois, []);
    dire("sur la fiche du héros, et nulle part ailleurs (ni réglages de la table, ni Cloudinary)");
    // Le suivant repart de rien.
    await p.evaluate(() => window.GRIMOIRE_CREATION.terminer()); await wait(600); await jusquAuBouton();
    assert.deepEqual(await p.evaluate(() => [document.getElementById("creation-voix-choisie").textContent, window.VOIX_TEMP]), ["Ta voix d'origine", null]);
    await ouvrir(); assert.equal(await choisie(), "nature"); assert.match(await p.textContent("#synthese-enregistrer"), /Enregistrer un extrait/); await p.click("#synthese-voix-callisto"); await donner();
    assert.equal((await fiche("creer")).donnees.base, "callisto");
    dire("le héros suivant repart de sa voix d'origine ; la création complète garde la voix aussi");
});
console.log("La voix du personnage, à la création : OK");
