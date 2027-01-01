// La variante 05 se lance depuis l'atelier des Paramètres, jamais en jeu.
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

await testerEnPartie(async ({ p }) => {
    p.setDefaultTimeout(20000);
    await p.evaluate(() => {
        window.verifierMdpParametres = async mot => mot === "test";
        window.initialiserPlateau();
    });
    assert.deepEqual(await p.evaluate(() => ["flamme-dansante", "jeu-flamme-dansante", "jeu-boule-de-feu"]
        .map(window.animationJeuExiste)), [false, false, true]);
    await p.tap("#grimoire-btn-parametres");
    await p.fill("#grimoire-mdp-param", "test");
    await p.tap("#grimoire-param-deverrouiller");
    await p.tap("#grimoire-param-studio");
    const jouer = p.locator('[data-anim="boule-de-feu"] .studio-anim-jouer');
    const toile = p.locator('#studio-pions canvas[data-motif="flamme-dansante"]');
    assert.equal(await p.locator(".studio-anim-jouer", { hasText: "Flamme dansante" }).count(), 1);
    await p.tap("#studio-btn-ralenti");
    // Les mêmes instants de vol, quelle que soit la cadence du navigateur de test.
    const debut = Date.now();
    await p.clock.install({ time: debut });
    await p.clock.pauseAt(debut + 1000);
    for (const [width, height] of [[1600, 900], [1194, 834], [834, 1194]]) {
        await p.setViewportSize({ width, height });
        await p.evaluate(w => {
            window.replacerPionsStudio();
            if (w !== 834) {
                window.deplacerPionStudio("ennemi", w === 1600 ? 2 : -2, w === 1600 ? -1 : 0);
                window.recentrerStudio();
            }
        }, width);
        const etat = () => p.evaluate(() => [...document.querySelectorAll(".studio-pion, #studio-image-carte, #studio-plateau")]
            .map(el => [el.id, el.style.cssText, el.getAttribute("src"), el.dataset.q, el.dataset.r]));
        const avant = await etat();
        if (width === 1600) await jouer.click();
        else await jouer.tap();
        await toile.waitFor();
        const vol = [];
        for (let i = 0; i < 16; i++) {
            await p.clock.fastForward(200);
            if (!await toile.count()) break;
            const mesure = await toile.evaluate(el => {
                const { centre, axe } = window.OUTILS_ANIMATION;
                const a = centre(document.querySelector("#studio-pion-heros"), el.parentElement);
                const b = centre(document.querySelector("#studio-pion-ennemi"), el.parentElement);
                const v = axe(a, b);
                const m = new DOMMatrix(el.style.transform);
                const coeur = m.transformPoint(new DOMPoint(420, 90));
                const [r, g, bleu, alpha] = el.getContext("2d").getImageData(el.width * 0.84, el.height / 2, 1, 1).data;
                return { blanc: r > 240 && g > 240 && bleu > 200 && alpha > 210, t: axe(a, coeur).d / v.d,
                    ecart: Math.abs((coeur.x - a.x) * v.uy - (coeur.y - a.y) * v.ux) };
            });
            if (mesure.blanc) vol.push(mesure);
        }
        assert(vol.some(m => m.t < 0.3) && vol.some(m => m.t > 0.4 && m.t < 0.7)
            && vol.some(m => Math.abs(m.t - 1) < 0.01) && vol.every(m => m.ecart < 1), JSON.stringify(vol));
        assert.equal(await toile.count(), 0);
        assert.deepEqual(await etat(), avant);
        console.log(width, height, vol.length, "images avec cœur sur l’axe des pions");
    }
    await jouer.tap();
    await toile.waitFor();
    await p.tap(".studio-fermer");
    assert.equal(await toile.count(), 0);
});
