// Griffe lumineuse, depuis les Paramètres du livre, à la souris puis au toucher.
import assert from "node:assert/strict";
import { testerEnPartie } from "./partie_simulee.mjs";

await testerEnPartie(async ({ p }) => {
    p.setDefaultTimeout(20000);
    await p.evaluate(() => {
        window.verifierMdpParametres = async mot => mot === "test";
        window.initialiserPlateau();
    });
    await p.setViewportSize({ width: 1600, height: 900 });
    await p.click("#grimoire-btn-parametres");
    await p.fill("#grimoire-mdp-param", "test");
    await p.click("#grimoire-param-deverrouiller");
    await p.click("#grimoire-param-studio");
    const jouer = p.locator('[data-anim="attaque-legere"] .studio-anim-jouer');
    const toile = p.locator('#studio-pions canvas[data-motif="griffe-lumineuse"]');
    assert.equal(await p.locator(".studio-anim-jouer", { hasText: "Griffe lumineuse" }).count(), 1);
    assert.deepEqual(await p.evaluate(() => ["attaque-legere", "jeu-attaque-legere", "jeu-griffe-lumineuse"]
        .map(window.animationJeuExiste)), [false, true, false]);

    const debut = Date.now();
    await p.clock.install({ time: debut });
    await p.clock.pauseAt(debut + 1000);
    const pixels = () => toile.evaluate(el => {
        const c = el.getContext("2d");
        const rgba = c.getImageData(0, 0, el.width, el.height).data;
        let ivoire = 0, or = 0, front = 0;
        for (let i = 0; i < rgba.length; i += 4) {
            if (rgba[i + 3] < 140) continue;
            if (rgba[i] > 230 && rgba[i+1] > 230 && rgba[i+2] > 210) {
                ivoire++;
                front = Math.max(front, (i / 4 % el.width) / el.width);
            }
            if (rgba[i] > 225 && rgba[i+1] > 100 && rgba[i+2] < 100) or++;
        }
        return { ivoire, or, front };
    });
    for (const [width, height] of [[1600, 900], [1194, 834], [834, 1194]]) {
        await p.setViewportSize({ width, height });
        const activer = el => width === 1600 ? el.click() : el.tap();
        if (width === 1194) await activer(p.locator("#studio-btn-ralenti"));
        const avancer = ms => p.clock.fastForward(width === 1600 ? ms : ms * 2.5);
        for (const zoom of ["Dézoomer", "Zoomer"]) {
            await p.evaluate(() => window.replacerPionsStudio());
            await activer(p.getByTitle(zoom, { exact: true }));
            await activer(jouer);
            await avancer(100);
            const depart = await pixels();
            await avancer(80);
            const contact = await pixels();
            await avancer(124);
            const fin = await pixels();
            console.log(width, height, zoom, { depart, contact, fin });
            assert(depart.ivoire > 20 && !depart.or && contact.front > depart.front);
            assert(contact.or > 5 && contact.ivoire > depart.ivoire && fin.ivoire < contact.ivoire / 3);
            await avancer(360);
            assert.equal(await toile.count(), 0);
        }
    }
    await jouer.tap();
    await toile.waitFor();
    await p.tap(".studio-fermer");
    assert.equal(await toile.count(), 0);
});
