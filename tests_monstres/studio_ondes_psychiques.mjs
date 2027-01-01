// Paramètres du livre → Studio. Les ondes sont locales à la cible, y compris au ralenti.
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

await testerEnPartie(async ({ p }) => {
    await p.evaluate(() => {
        window.verifierMdpParametres = async mot => mot === "test";
        window.initialiserPlateau();
    });
    await p.click("#grimoire-btn-parametres");
    await p.fill("#grimoire-mdp-param", "test");
    await p.click("#grimoire-param-deverrouiller");
    await p.click("#grimoire-param-studio");
    const jouer = p.locator('[data-anim="mots-de-pouvoir"] .studio-anim-jouer');
    await jouer.waitFor();
    assert.equal(await p.locator(".studio-anim-jouer", { hasText: "Distorsion mentale" }).count(), 1);
    assert.deepEqual(await p.evaluate(() => ["jeu-mots-de-pouvoir", "jeu-ondes-psychiques"].map(window.animationJeuExiste)), [true, false]);
    const effets = p.locator("#studio-pions .anim-effet");
    const debut = Date.now();
    await p.clock.install({ time: debut });
    await p.clock.pauseAt(debut + 1000);
    for (const [width, height] of [[1600, 900], [1194, 834], [834, 1194]]) {
        await p.setViewportSize({ width, height });
        await p.evaluate(w => {
            window.replacerPionsStudio();
            if (w !== 834) window.deplacerPionStudio("ennemi", 6, -3);
            window.recentrerStudio();
            window.__sonsCombatDemandes = [];
        }, width);
        const ralenti = width === 1194;
        if (ralenti) await p.tap("#studio-btn-ralenti");
        if (width === 1600) await jouer.click();
        else await jouer.tap();
        const avancer = ms => p.clock.fastForward(ralenti ? ms * 2.5 : ms);
        await avancer(330);
        const lire = () => effets.evaluateAll(els => els.map(el => {
            const pion = document.querySelector(el.dataset.motif === "cercle-psychique" ? "#studio-pion-heros" : "#studio-pion-ennemi");
            const a = el.getBoundingClientRect(), b = pion.getBoundingClientRect();
            const centre = Math.abs(a.x + a.width / 2 - b.x - b.width / 2) < 1 && Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 1;
            const n = el.width / 2;
            const pixels = el.getContext("2d").getImageData(n, n, n, 1).data;
            const rayons = [];
            for (let x = 0; x < n; x++) {
                if (pixels[4*x+3] > 170 && pixels[4*x+2] > 155) rayons.push(x * a.width / el.width / b.width);
            }
            return { motif: el.dataset.motif, centre, min: rayons[0], max: rayons.at(-1) };
        }));
        const depart = await lire();
        await avancer(510);
        const plein = await lire();
        assert.deepEqual(plein.map(e => e.motif), ["cercle-psychique", "ondes-psychiques"]);
        assert(plein.every(e => e.centre && e.min > 0.47), JSON.stringify(plein));
        assert(plein[0].max < 0.6 && plein[1].max > 1.4 && plein[1].max > depart[1].max, JSON.stringify({ depart, plein }));
        assert.equal(await p.locator("#studio-pions .anim-arc-mots, #studio-pions .anim-sol-distorsion").count(), 0);
        await avancer(340);
        await avancer(570);
        await avancer(350);
        assert.equal(await effets.count(), 0);
        assert.deepEqual(await p.evaluate(() => window.__sonsCombatDemandes), ["mots", "distorsion-onde", "distorsion-onde", "distorsion-contact"]);
        if (ralenti) await p.tap("#studio-btn-ralenti");
        console.log(width, height, "cercles centrés, propagation, sons et nettoyage OK");
    }
    await jouer.tap();
    await p.tap(".studio-fermer");
    assert.equal(await effets.count(), 0);
});
