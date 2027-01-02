// Onde de choc (06), depuis les Paramètres, à la souris et au toucher.
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

await testerEnPartie(async ({ p }) => {
    await p.evaluate(() => {
        window.verifierMdpParametres = async mot => mot === "test";
        window.initialiserPlateau();
    });
    await p.setViewportSize({ width: 1600, height: 900 });
    await p.click("#grimoire-btn-parametres");
    await p.fill("#grimoire-mdp-param", "test");
    await p.click("#grimoire-param-deverrouiller");
    await p.click("#grimoire-param-studio");
    const jouer = p.locator('[data-anim="attaque-lourde"] .studio-anim-jouer');
    const toile = p.locator('#studio-pions canvas[data-motif="onde-de-choc"]');
    await jouer.waitFor();
    assert.equal(await jouer.count(), 1);
    assert.match(await jouer.innerText(), /Onde de choc/);
    assert.deepEqual(await p.evaluate(() => ["attaque-lourde", "jeu-attaque-lourde", "jeu-onde-de-choc"]
        .map(window.animationJeuExiste)), [false, true, false]);

    // Mesurer le croissant et la propagation de l'arc supérieur en diamètres de pion.
    const lire = () => toile.evaluate(el => {
        const n = el.width, rgba = el.getContext("2d").getImageData(0, 0, n, n).data;
        let ivoire = 0, or = 0, encre = 0, poussiere = 0, rayon = 0, centre = 0;
        for (let i = 0; i < rgba.length; i += 4) {
            const alpha = rgba[i + 3];
            if (alpha < 25) continue;
            const x = 4 * ((i / 4 % n) / n - 0.5), y = 4 * (Math.floor(i / 4 / n) / n - 0.5);
            if (x*x + y*y < 0.01) centre++;
            const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
            if (r > 245 && g > 240 && b > 220) {
                ivoire++;
                if (y < 0) rayon = Math.max(rayon, Math.hypot(x, y));
            }
            if (r > 245 && g > 210 && b < 190) or++;
            if (r < 45 && g < 45 && b < 45) encre++;
            if (r > 155 && r < 240 && g < 210 && b < 170) poussiere++;
        }
        return { ivoire, or, encre, poussiere, rayon, centre };
    });
    const debut = Date.now();
    await p.clock.install({ time: debut });
    await p.clock.pauseAt(debut + 1000);
    for (const [width, height] of [[1600, 900], [1194, 834], [834, 1194]]) {
        await p.setViewportSize({ width, height });
        const activer = el => width === 1600 ? el.click() : el.tap();
        await activer(p.getByText("Recentrer", { exact: true }));
        if (width === 1194) await activer(p.locator("#studio-btn-ralenti"));
        const avancer = ms => p.clock.fastForward(width === 1600 ? ms : ms * 2.5);
        await activer(p.getByTitle("Dézoomer", { exact: true }));
        await activer(jouer);
        await avancer(560);
        const approche = await lire();
        await avancer(150);
        const choc = await lire();
        assert.equal(await p.locator("#studio-pions canvas.anim-vfx").count(), 1);
        const taille = await toile.boundingBox();
        await activer(p.getByTitle("Zoomer", { exact: true }));
        await avancer(140);
        const onde = await lire();
        assert((await toile.boundingBox()).width > taille.width * 1.2);
        await avancer(310);
        const fin = await lire();
        console.log(width, height, { approche, choc, onde, fin });
        assert(approche.ivoire > 20 && !approche.or && choc.ivoire > approche.ivoire && choc.or > 50);
        assert(choc.encre > 100 && !choc.centre && onde.rayon > choc.rayon && onde.ivoire < choc.ivoire);
        assert(!fin.ivoire && !fin.or && fin.poussiere > 10 && !fin.centre);
        await avancer(300);
        assert.equal(await toile.count(), 0);
    }
    await jouer.tap();
    await p.clock.fastForward(1780);
    await toile.waitFor();
    await p.tap(".studio-fermer");
    assert.equal(await toile.count(), 0);
});
